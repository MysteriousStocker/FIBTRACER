export type Timeframe = '5m' | '15m' | '1h' | '1d' | '1wk';

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TimeValuePoint {
  time: number;
  value: number;
}

export interface SupertrendPoint {
  time: number;
  value: number;
  direction: 1 | -1; // 1 = bullish (uptrend), -1 = bearish (downtrend)
}

export interface MacdPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export interface SwingProV3Config {
  fastLength: number;
  slowLength: number;
  rsiLength: number;
  atrLength: number;
  atrFactor: number;
  pullbackLookback: number;
  cooldown: number;
  useVolume: boolean;
}

export const DEFAULT_SWING_PRO_CONFIG: SwingProV3Config = {
  fastLength: 20,
  slowLength: 50,
  rsiLength: 14,
  atrLength: 10,
  atrFactor: 3.0,
  pullbackLookback: 5,
  cooldown: 5,
  useVolume: false,
};

export interface SwingProV3Signal {
  time: number;
  price: number;
  type: 'BUY' | 'STRONG_BUY' | 'SELL';
  barIndex: number;
}

export interface SwingProV3Result {
  signals: SwingProV3Signal[];
  inTrade: boolean;
  lastSignal: SwingProV3Signal | null;
  currentBarSignal: SwingProV3Signal | null;
  totalBuys: number;
  totalStrongBuys: number;
  totalSells: number;
}

export interface IndicatorSnapshot {
  currentPrice: number;
  previousClose: number;
  rsi14: number | null;
  rsiSignal: 'OVERBOUGHT' | 'OVERSOLD' | 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  macd: {
    macd: number;
    signal: number;
    histogram: number;
    crossover: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  } | null;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  emaAlignment: 'BULLISH_STACK' | 'BEARISH_STACK' | 'MIXED';
  supertrend: {
    value: number;
    direction: 1 | -1;
    bias: 'BULLISH' | 'BEARISH';
  } | null;
  vwap: number | null;
  priceVsVwap: 'ABOVE' | 'BELOW' | 'AT';
  volume: number;
  volumeSma20: number | null;
  volumeRatio: number | null;
  atr14: number | null;
  swingHigh: { price: number; time: number; index: number };
  swingLow: { price: number; time: number; index: number };
  swingDurationBars: number;
  swingProV3: {
    inTrade: boolean;
    lastSignal: SwingProV3Signal | null;
    currentBarSignal: SwingProV3Signal | null;
    totalBuys: number;
    totalStrongBuys: number;
    totalSells: number;
  };
}

export interface ChartIndicators {
  ema20: TimeValuePoint[];
  ema50: TimeValuePoint[];
  ema200: TimeValuePoint[];
  supertrend: SupertrendPoint[];
  vwap: TimeValuePoint[];
  volumeSma20: TimeValuePoint[];
  rsi14: TimeValuePoint[];
  macd: MacdPoint[];
  swingProV3: SwingProV3Result;
}

export interface StockSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface LiveQuote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  marketState: string;
  price: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  previousClose: number;
  volume: number;
  timestamp: number;
}

export interface FibLevel {
  level: string;
  price: number;
  yPercent?: number;
}

export interface SupportResistanceZone {
  type: 'SUPPORT' | 'RESISTANCE';
  price: number;
  strength: 'STRONG' | 'MEDIUM' | 'WEAK';
  timeframe: string;
  yPercent?: number;
}

export interface AnalysisResult {
  trend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS';
  tradable: boolean;
  stockInfo: {
    name: string;
    symbol?: string;
    currency?: string;
    timeframe: string;
    currentPrice: number;
  };
  priceAxisRef?: {
    top: { price: number; yBox?: number[]; yPercent?: number };
    bottom: { price: number; yBox?: number[]; yPercent?: number };
  };
  swingPoints: {
    A: { label: string; price: number; yPercent?: number };
    B: { label: string; price: number; yPercent?: number };
  };
  swingDurationBars?: number;
  fibLevels: FibLevel[];
  tradeSetup: {
    exactBuyPrice: {
      price: number;
      triggerCondition: string;
      confidence: string;
    };
    exactSellPrice: {
      price: number;
      triggerCondition: string;
      expectedGain: string;
    };
    buyZone: {
      from: number;
      to: number;
      confidence: string;
      reason: string;
    };
    stopLoss: {
      price: number;
      reason: string;
    };
    targets: Array<{
      label: string;
      price: number;
      gain: string;
      expectedTimePeriod?: string;
    }>;
    holdUntil?: {
      price: number;
      condition: string;
    };
  };
  indicatorSignals?: {
    rsi: string;
    macd: string;
    emaAlignment: string;
    supertrend: string;
    vwap: string;
    volumeSma: string;
    overallBias: string;
  };
  supportResistance: SupportResistanceZone[];
  analysis: {
    character: string;
    confluence: string;
    recommendation: 'BUY' | 'SELL' | 'WAIT' | 'AVOID';
    summary: string;
  };
}

export interface HistoryItem {
  id: number;
  symbol?: string | null;
  stock_name?: string | null;
  timeframe?: string | null;
  mode?: string | null;
  currency?: string | null;
  current_price?: number | null;
  exact_buy_price?: number | null;
  exact_sell_price?: number | null;
  trend?: string | null;
  recommendation?: string | null;
  image: string;
  analysis: string;
  timestamp: string;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  HKD: 'HK$',
  CAD: 'C$',
  AUD: 'A$',
  CHF: 'CHF ',
  SGD: 'S$',
  KRW: '₩',
};

export function getCurrencySymbol(currency?: string | null): string {
  if (!currency) return '₹';
  const code = currency.toUpperCase();
  return CURRENCY_SYMBOLS[code] ?? `${code} `;
}

export function formatPrice(value: number | null | undefined, currency?: string | null): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  const sym = getCurrencySymbol(currency);
  const code = (currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  const abs = Math.abs(num);
  const decimals = abs < 1 ? 4 : abs < 10 ? 3 : 2;
  const formatted = num.toLocaleString(locale, {
    minimumFractionDigits: decimals === 2 ? 2 : decimals,
    maximumFractionDigits: decimals,
  });
  return `${sym}${formatted}`;
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

function round2(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function calculateEMA(candles: Candle[], period: number): TimeValuePoint[] {
  if (candles.length < period) return [];
  const k = 2 / (period + 1);
  const result: TimeValuePoint[] = [];

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  result.push({ time: candles[period - 1].time, value: round2(ema) });

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: round2(ema) });
  }
  return result;
}

export function calculateVolumeSMA(candles: Candle[], period = 20): TimeValuePoint[] {
  if (candles.length < period) return [];
  const result: TimeValuePoint[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].volume;
    if (i >= period) {
      sum -= candles[i - period].volume;
    }
    if (i >= period - 1) {
      result.push({ time: candles[i].time, value: Math.round(sum / period) });
    }
  }
  return result;
}

export function calculateRSI(candles: Candle[], period = 14): TimeValuePoint[] {
  if (candles.length <= period) return [];
  const result: TimeValuePoint[] = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  const firstRsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRs);
  result.push({ time: candles[period].time, value: Math.round(firstRsi * 100) / 100 });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
    result.push({ time: candles[i].time, value: Math.round(rsi * 100) / 100 });
  }
  return result;
}

export function calculateMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): MacdPoint[] {
  if (candles.length < slow + signalPeriod) return [];
  const emaFast = calculateEMA(candles, fast);
  const emaSlow = calculateEMA(candles, slow);

  const fastMap = new Map<number, number>();
  for (const p of emaFast) fastMap.set(p.time, p.value);

  const macdRaw: TimeValuePoint[] = [];
  for (const p of emaSlow) {
    const f = fastMap.get(p.time);
    if (f !== undefined) {
      macdRaw.push({ time: p.time, value: f - p.value });
    }
  }
  if (macdRaw.length < signalPeriod) return [];

  const k = 2 / (signalPeriod + 1);
  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) sum += macdRaw[i].value;
  let signal = sum / signalPeriod;

  const result: MacdPoint[] = [];
  result.push({
    time: macdRaw[signalPeriod - 1].time,
    macd: round2(macdRaw[signalPeriod - 1].value),
    signal: round2(signal),
    histogram: round2(macdRaw[signalPeriod - 1].value - signal),
  });

  for (let i = signalPeriod; i < macdRaw.length; i++) {
    const m = macdRaw[i].value;
    signal = m * k + signal * (1 - k);
    result.push({
      time: macdRaw[i].time,
      macd: round2(m),
      signal: round2(signal),
      histogram: round2(m - signal),
    });
  }
  return result;
}

export function calculateVWAP(candles: Candle[]): TimeValuePoint[] {
  if (candles.length === 0) return [];
  // Detect intraday vs daily/weekly: if average delta < 12 hours, reset VWAP at UTC day boundaries
  const isIntraday =
    candles.length >= 2 && candles[candles.length - 1].time - candles[0].time < candles.length * 43200;

  const result: TimeValuePoint[] = [];
  let cumPV = 0;
  let cumV = 0;
  let lastDay = '';

  for (const c of candles) {
    const dayKey = new Date(c.time * 1000).toISOString().slice(0, 10);
    if (isIntraday && dayKey !== lastDay) {
      cumPV = 0;
      cumV = 0;
      lastDay = dayKey;
    }
    const tp = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    cumPV += tp * vol;
    cumV += vol;
    result.push({ time: c.time, value: round2(cumPV / cumV) });
  }
  return result;
}

export function calculateATR(candles: Candle[], period = 10): number[] {
  if (candles.length === 0) return [];
  const trs: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      trs.push(c.high - c.low);
    } else {
      const prevClose = candles[i - 1].close;
      trs.push(
        Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose))
      );
    }
  }

  const atrs: number[] = new Array(candles.length).fill(0);
  if (candles.length < period) return atrs;

  let sum = 0;
  for (let i = 0; i < period; i++) sum += trs[i];
  atrs[period - 1] = sum / period;

  for (let i = period; i < candles.length; i++) {
    atrs[i] = (atrs[i - 1] * (period - 1) + trs[i]) / period;
  }
  return atrs;
}

export function calculateSupertrend(
  candles: Candle[],
  period = 10,
  multiplier = 3
): SupertrendPoint[] {
  if (candles.length < period + 2) return [];
  const atr = calculateATR(candles, period);
  const result: SupertrendPoint[] = [];

  let finalUpper = 0;
  let finalLower = 0;
  let supertrend = 0;
  let direction: 1 | -1 = 1;

  for (let i = period - 1; i < candles.length; i++) {
    const c = candles[i];
    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + multiplier * atr[i];
    const basicLower = hl2 - multiplier * atr[i];

    if (i === period - 1) {
      finalUpper = basicUpper;
      finalLower = basicLower;
      direction = c.close >= hl2 ? 1 : -1;
      supertrend = direction === 1 ? finalLower : finalUpper;
    } else {
      const prevClose = candles[i - 1].close;
      finalUpper = basicUpper < finalUpper || prevClose > finalUpper ? basicUpper : finalUpper;
      finalLower = basicLower > finalLower || prevClose < finalLower ? basicLower : finalLower;

      if (direction === 1) {
        if (c.close < finalLower) {
          direction = -1;
          supertrend = finalUpper;
        } else {
          direction = 1;
          supertrend = finalLower;
        }
      } else {
        if (c.close > finalUpper) {
          direction = 1;
          supertrend = finalLower;
        } else {
          direction = -1;
          supertrend = finalUpper;
        }
      }
    }

    result.push({
      time: c.time,
      value: round2(supertrend),
      direction,
    });
  }

  return result;
}

export function calculateSwingProV3(
  candles: Candle[],
  config: SwingProV3Config = DEFAULT_SWING_PRO_CONFIG
): SwingProV3Result {
  const empty: SwingProV3Result = {
    signals: [],
    inTrade: false,
    lastSignal: null,
    currentBarSignal: null,
    totalBuys: 0,
    totalStrongBuys: 0,
    totalSells: 0,
  };
  if (candles.length < Math.max(config.slowLength, 35)) return empty;

  const emaFastArr = calculateEMA(candles, config.fastLength);
  const emaSlowArr = calculateEMA(candles, config.slowLength);
  const rsiArr = calculateRSI(candles, config.rsiLength);
  const macdArr = calculateMACD(candles, 12, 26, 9);
  const stArr = calculateSupertrend(candles, config.atrLength, config.atrFactor);
  const volSmaArr = calculateVolumeSMA(candles, 20);

  const emaFastMap = new Map(emaFastArr.map((p) => [p.time, p.value]));
  const emaSlowMap = new Map(emaSlowArr.map((p) => [p.time, p.value]));
  const rsiMap = new Map(rsiArr.map((p) => [p.time, p.value]));
  const macdMap = new Map(macdArr.map((p) => [p.time, p]));
  const stMap = new Map(stArr.map((p) => [p.time, p]));
  const volSmaMap = new Map(volSmaArr.map((p) => [p.time, p.value]));

  const signals: SwingProV3Signal[] = [];
  let lastBuyBar: number | null = null;
  let inTrade = false;
  let totalBuys = 0;
  let totalStrongBuys = 0;
  let totalSells = 0;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];

    const ema20 = emaFastMap.get(c.time);
    const prevEma20 = emaFastMap.get(prev.time);
    const ema50 = emaSlowMap.get(c.time);
    const prevEma50 = emaSlowMap.get(prev.time);
    const rsiVal = rsiMap.get(c.time);
    const prevRsi = rsiMap.get(prev.time);
    const macdCur = macdMap.get(c.time);
    const macdPrev = macdMap.get(prev.time);
    const stCur = stMap.get(c.time);
    const stPrev = stMap.get(prev.time);
    const avgVol = volSmaMap.get(c.time);

    if (
      ema20 === undefined ||
      prevEma20 === undefined ||
      ema50 === undefined ||
      prevEma50 === undefined ||
      rsiVal === undefined ||
      prevRsi === undefined ||
      !macdCur ||
      !macdPrev ||
      !stCur ||
      !stPrev
    ) {
      continue;
    }

    const volumeOK = !config.useVolume || (avgVol !== undefined && c.volume > avgVol);
    const trendOK = c.close > ema50 && ema50 >= prevEma50 && ema20 > prevEma20;

    // ta.lowest(low - ema20, pullbackLookback)[1] <= 0
    let lowestDiff = Infinity;
    const startPb = Math.max(0, i - config.pullbackLookback);
    for (let k = startPb; k < i; k++) {
      const kEma20 = emaFastMap.get(candles[k].time);
      if (kEma20 !== undefined) {
        const diff = candles[k].low - kEma20;
        if (diff < lowestDiff) lowestDiff = diff;
      }
    }
    const pullback = lowestDiff <= 0;

    // ta.crossover(close, ema20)
    const recovery = prev.close <= prevEma20 && c.close > ema20;

    const momentumOK = rsiVal > 45 && rsiVal > prevRsi;
    const macdOK = macdCur.histogram > macdPrev.histogram && macdCur.macd > macdCur.signal;

    const buySetup = trendOK && pullback && recovery && momentumOK && macdOK && volumeOK;
    // Pine Script direction < 0 equals stCur.direction === 1 (bullish)
    const strongSetup = buySetup && ema20 > ema50 && stCur.direction === 1 && rsiVal > 50;

    const canBuy = lastBuyBar === null || i - lastBuyBar > config.cooldown;
    const buySignal = buySetup && canBuy;
    const strongBuy = buySignal && strongSetup;

    if (buySignal) {
      lastBuyBar = i;
      inTrade = true;
      const sig: SwingProV3Signal = {
        time: c.time,
        price: c.close,
        type: strongBuy ? 'STRONG_BUY' : 'BUY',
        barIndex: i,
      };
      signals.push(sig);
      if (strongBuy) totalStrongBuys++;
      else totalBuys++;
    }

    // sellSetup = ta.crossunder(close, supertrend) or ta.crossunder(ema20, ema50)
    const crossunderSt = prev.close >= stPrev.value && c.close < stCur.value;
    const crossunderEma = prevEma20 >= prevEma50 && ema20 < ema50;
    const sellSetup = crossunderSt || crossunderEma;
    const sellSignal = inTrade && sellSetup;

    if (sellSignal) {
      inTrade = false;
      const sig: SwingProV3Signal = {
        time: c.time,
        price: c.close,
        type: 'SELL',
        barIndex: i,
      };
      signals.push(sig);
      totalSells++;
    }
  }

  const lastSignal = signals.length > 0 ? signals[signals.length - 1] : null;
  const currentBarSignal =
    lastSignal && lastSignal.barIndex === candles.length - 1 ? lastSignal : null;

  return {
    signals,
    inTrade,
    lastSignal,
    currentBarSignal,
    totalBuys,
    totalStrongBuys,
    totalSells,
  };
}

export function computeAllIndicators(
  candles: Candle[],
  swingConfig: SwingProV3Config = DEFAULT_SWING_PRO_CONFIG
): {
  indicators: ChartIndicators;
  snapshot: IndicatorSnapshot;
} {
  const ema20 = calculateEMA(candles, swingConfig.fastLength);
  const ema50 = calculateEMA(candles, swingConfig.slowLength);
  const ema200 = calculateEMA(candles, 200);
  const supertrend = calculateSupertrend(candles, swingConfig.atrLength, swingConfig.atrFactor);
  const vwap = calculateVWAP(candles);
  const volumeSma20 = calculateVolumeSMA(candles, 20);
  const rsi14 = calculateRSI(candles, swingConfig.rsiLength);
  const macd = calculateMACD(candles, 12, 26, 9);
  const atrSeries = calculateATR(candles, 14);
  const swingProV3 = calculateSwingProV3(candles, swingConfig);

  const lastCandle = candles[candles.length - 1] ?? {
    time: Math.floor(Date.now() / 1000),
    open: 0,
    high: 0,
    low: 0,
    close: 0,
    volume: 0,
  };
  const prevCandle = candles[candles.length - 2] ?? lastCandle;

  const latestRsi = rsi14[rsi14.length - 1]?.value ?? null;
  let rsiSignal: IndicatorSnapshot['rsiSignal'] = 'NEUTRAL';
  if (latestRsi !== null) {
    if (latestRsi >= 70) rsiSignal = 'OVERBOUGHT';
    else if (latestRsi <= 30) rsiSignal = 'OVERSOLD';
    else if (latestRsi >= 55) rsiSignal = 'BULLISH';
    else if (latestRsi <= 45) rsiSignal = 'BEARISH';
  }

  const latestMacd = macd[macd.length - 1] ?? null;
  const prevMacd = macd[macd.length - 2] ?? null;
  let macdCrossover: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
  if (latestMacd) {
    if (latestMacd.macd > latestMacd.signal) macdCrossover = 'BULLISH';
    else if (latestMacd.macd < latestMacd.signal) macdCrossover = 'BEARISH';
    if (prevMacd && prevMacd.macd <= prevMacd.signal && latestMacd.macd > latestMacd.signal) {
      macdCrossover = 'BULLISH';
    } else if (prevMacd && prevMacd.macd >= prevMacd.signal && latestMacd.macd < latestMacd.signal) {
      macdCrossover = 'BEARISH';
    }
  }

  const e20 = ema20[ema20.length - 1]?.value ?? null;
  const e50 = ema50[ema50.length - 1]?.value ?? null;
  const e200 = ema200[ema200.length - 1]?.value ?? null;
  let emaAlignment: IndicatorSnapshot['emaAlignment'] = 'MIXED';
  if (e20 !== null && e50 !== null) {
    if (lastCandle.close > e20 && e20 > e50 && (e200 === null || e50 > e200)) {
      emaAlignment = 'BULLISH_STACK';
    } else if (lastCandle.close < e20 && e20 < e50 && (e200 === null || e50 < e200)) {
      emaAlignment = 'BEARISH_STACK';
    }
  }

  const latestSt = supertrend[supertrend.length - 1] ?? null;
  const latestVwap = vwap[vwap.length - 1]?.value ?? null;
  const priceVsVwap: IndicatorSnapshot['priceVsVwap'] =
    latestVwap === null
      ? 'AT'
      : lastCandle.close > latestVwap * 1.001
      ? 'ABOVE'
      : lastCandle.close < latestVwap * 0.999
      ? 'BELOW'
      : 'AT';

  const latestVolSma = volumeSma20[volumeSma20.length - 1]?.value ?? null;
  const volumeRatio =
    latestVolSma && latestVolSma > 0 ? Math.round((lastCandle.volume / latestVolSma) * 100) / 100 : null;

  // Find significant swing high and swing low over recent 80 bars
  const lookbackStart = Math.max(0, candles.length - 80);
  let swingHigh = { price: -Infinity, time: lastCandle.time, index: candles.length - 1 };
  let swingLow = { price: Infinity, time: lastCandle.time, index: candles.length - 1 };
  for (let i = lookbackStart; i < candles.length; i++) {
    if (candles[i].high > swingHigh.price) {
      swingHigh = { price: candles[i].high, time: candles[i].time, index: i };
    }
    if (candles[i].low < swingLow.price) {
      swingLow = { price: candles[i].low, time: candles[i].time, index: i };
    }
  }
  if (!Number.isFinite(swingHigh.price)) {
    swingHigh = { price: lastCandle.high, time: lastCandle.time, index: candles.length - 1 };
  }
  if (!Number.isFinite(swingLow.price)) {
    swingLow = { price: lastCandle.low, time: lastCandle.time, index: candles.length - 1 };
  }

  const swingDurationBars = Math.max(5, Math.abs(swingHigh.index - swingLow.index));
  const latestAtr = atrSeries.length > 0 ? round2(atrSeries[atrSeries.length - 1]) : null;

  return {
    indicators: {
      ema20,
      ema50,
      ema200,
      supertrend,
      vwap,
      volumeSma20,
      rsi14,
      macd,
      swingProV3,
    },
    snapshot: {
      currentPrice: lastCandle.close,
      previousClose: prevCandle.close,
      rsi14: latestRsi,
      rsiSignal,
      macd: latestMacd
        ? {
            macd: latestMacd.macd,
            signal: latestMacd.signal,
            histogram: latestMacd.histogram,
            crossover: macdCrossover,
          }
        : null,
      ema20: e20,
      ema50: e50,
      ema200: e200,
      emaAlignment,
      supertrend: latestSt
        ? {
            value: latestSt.value,
            direction: latestSt.direction,
            bias: latestSt.direction === 1 ? 'BULLISH' : 'BEARISH',
          }
        : null,
      vwap: latestVwap,
      priceVsVwap,
      volume: lastCandle.volume,
      volumeSma20: latestVolSma,
      volumeRatio,
      atr14: latestAtr,
      swingHigh,
      swingLow,
      swingDurationBars,
      swingProV3: {
        inTrade: swingProV3.inTrade,
        lastSignal: swingProV3.lastSignal,
        currentBarSignal: swingProV3.currentBarSignal,
        totalBuys: swingProV3.totalBuys,
        totalStrongBuys: swingProV3.totalStrongBuys,
        totalSells: swingProV3.totalSells,
      },
    },
  };
}

function getTimeUnit(tf?: string): string {
  if (!tf) return 'bars';
  const t = tf.toUpperCase();
  if (t === '1D' || t.includes('DAY')) return 'trading days';
  if (t === '1W' || t === '1WK' || t.includes('WEEK')) return 'weeks';
  if (t.includes('MO') || (t.includes('M') && !t.includes('MIN') && !t.endsWith('M'))) return 'months';
  if (t.includes('H') || t.includes('HR')) return 'hours';
  if (t.includes('MIN') || t === '15M' || t === '5M' || t === '1M') return 'candles';
  return 'bars';
}

function roundTargetPrice(value: number): number {
  const abs = Math.abs(value);
  const factor = abs < 1 ? 10000 : abs < 10 ? 1000 : 100;
  return Math.round(value * factor) / factor;
}

function formatGainPct(targetPrice: number, basePrice: number): string {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return '+0.00%';
  const pct = ((targetPrice - basePrice) / basePrice) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

export function verifyUpsideTargets(r: AnalysisResult): AnalysisResult {
  if (!r || !r.tradeSetup) return r;

  const pA = Number(r.swingPoints?.A?.price || 0);
  const pB = Number(r.swingPoints?.B?.price || 0);
  const rawCurr = Number(r.stockInfo?.currentPrice || 0);
  const currentPrice =
    Number.isFinite(rawCurr) && rawCurr > 0
      ? rawCurr
      : Number(r.tradeSetup.exactBuyPrice?.price || 0) > 0
        ? Number(r.tradeSetup.exactBuyPrice.price)
        : Math.max(pA, pB, 1);

  if (r.stockInfo && (!Number.isFinite(r.stockInfo.currentPrice) || r.stockInfo.currentPrice <= 0)) {
    r.stockInfo.currentPrice = currentPrice;
  }

  const unit = getTimeUnit(r.stockInfo?.timeframe);
  const bars = Math.max(5, Number(r.swingDurationBars) || 20);
  const rawSwingRange = Math.abs(pB - pA);
  const effectiveRange =
    rawSwingRange > currentPrice * 0.01 ? rawSwingRange : Math.max(currentPrice * 0.06, 0.01);

  const minFloor = roundTargetPrice(currentPrice * 1.005);
  const minStepPct = 0.008; // Minimum 0.8% separation between consecutive target tiers

  interface CandidateTarget {
    label: string;
    price: number;
    expectedTimePeriod?: string;
    priority: number;
  }

  const candidates: CandidateTarget[] = [];

  // 1. Keep valid AI-suggested targets strictly above today's rate
  const origTargets = Array.isArray(r.tradeSetup.targets) ? r.tradeSetup.targets : [];
  origTargets.forEach((t, idx) => {
    const p = roundTargetPrice(Number(t?.price));
    if (Number.isFinite(p) && p >= minFloor && p > currentPrice) {
      candidates.push({
        label: String(t?.label || `Target ${idx + 1}`).trim(),
        price: p,
        expectedTimePeriod: t?.expectedTimePeriod,
        priority: 1,
      });
    }
  });

  // 2. Add Fib levels strictly above today's rate
  const fibLevels = Array.isArray(r.fibLevels) ? r.fibLevels : [];
  const f0 = fibLevels.find((l) => l.level === '0%');
  const f100 = fibLevels.find((l) => l.level === '100%');
  const fibHigh = Math.max(
    f0?.price ?? 0,
    f100?.price ?? 0,
    pA,
    pB
  );

  for (const lv of fibLevels) {
    const p = roundTargetPrice(Number(lv.price));
    if (Number.isFinite(p) && p >= minFloor && p > currentPrice) {
      candidates.push({
        label:
          lv.level === '0%'
            ? 'Previous Swing High (0%)'
            : lv.level === '100%'
              ? 'Major Swing High (100%)'
              : `${lv.level} Fibonacci Resistance`,
        price: p,
        priority: 2,
      });
    }
  }

  // 3. Add overhead RESISTANCE zones strictly above today's rate
  const srZones = Array.isArray(r.supportResistance) ? r.supportResistance : [];
  for (const sr of srZones) {
    if (sr?.type === 'RESISTANCE') {
      const p = roundTargetPrice(Number(sr.price));
      if (Number.isFinite(p) && p >= minFloor && p > currentPrice) {
        candidates.push({
          label: `${sr.strength === 'STRONG' ? 'Strong ' : ''}Overhead Resistance`,
          price: p,
          priority: 2,
        });
      }
    }
  }

  // 4. Add Fibonacci Extensions above swing high / currentPrice
  const extBase = fibHigh > currentPrice ? fibHigh : currentPrice;
  const extSpecs = [
    { mult: 0.272, label: '127.2% Fibonacci Extension' },
    { mult: 0.414, label: '141.4% Fibonacci Extension' },
    { mult: 0.618, label: '161.8% Golden Extension' },
    { mult: 1.0, label: '200% Fibonacci Extension' },
    { mult: 1.618, label: '261.8% Fibonacci Extension' },
  ];
  for (const ext of extSpecs) {
    const p = roundTargetPrice(extBase + effectiveRange * ext.mult);
    if (Number.isFinite(p) && p >= minFloor && p > currentPrice) {
      candidates.push({
        label: ext.label,
        price: p,
        priority: 3,
      });
    }
  }

  // Sort ascending by price, breaking ties by higher priority (lower priority number)
  candidates.sort((a, b) => (a.price !== b.price ? a.price - b.price : a.priority - b.priority));

  const selected: CandidateTarget[] = [];
  for (const cand of candidates) {
    if (selected.length >= 3) break;
    const prevPrice = selected.length > 0 ? selected[selected.length - 1].price : currentPrice;
    const minNext = roundTargetPrice(prevPrice * (1 + minStepPct));
    if (cand.price > currentPrice && cand.price >= minFloor && (selected.length === 0 || cand.price >= minNext)) {
      selected.push(cand);
    }
  }

  // 5. Fallback synthesis if fewer than 3 distinct targets above today's rate
  const fallbackMultipliers = [1.03, 1.065, 1.11];
  while (selected.length < 3) {
    const idx = selected.length;
    const anchor = idx === 0 ? currentPrice : selected[idx - 1].price;
    const rawStep = Math.max(
      anchor * (1 + Math.max(0.025, effectiveRange / Math.max(currentPrice, 1) * 0.35)),
      currentPrice * fallbackMultipliers[idx]
    );
    let candidatePrice = roundTargetPrice(rawStep);
    if (candidatePrice <= anchor) {
      candidatePrice = roundTargetPrice(anchor * 1.025 + (currentPrice < 1 ? 0.001 : 0.05));
    }
    selected.push({
      label:
        idx === 0
          ? 'Upside Breakout Target'
          : idx === 1
            ? '127.2% Projected Extension'
            : '161.8% Extended Target',
      price: candidatePrice,
      priority: 4,
    });
  }

  const timeFactors = [0.618, 1.272, 1.618];
  r.tradeSetup.targets = selected.slice(0, 3).map((t, idx) => {
    const cleanLabel = t.label.replace(/^Target\s*\d+\s*[-:()]*/i, '').replace(/\)$/, '').trim();
    const displayLabel = cleanLabel
      ? `Target ${idx + 1} (${cleanLabel})`
      : `Target ${idx + 1}`;
    const defaultPeriod = `Est. ${Math.max(3 + idx * 3, Math.round(bars * timeFactors[idx]))} ${unit}`;
    return {
      label: displayLabel,
      price: t.price,
      gain: formatGainPct(t.price, currentPrice),
      expectedTimePeriod: t.expectedTimePeriod || origTargets[idx]?.expectedTimePeriod || defaultPeriod,
    };
  });

  // Verify exactSellPrice is also strictly above today's rate
  const currency = r.stockInfo?.currency;
  const firstTarget = r.tradeSetup.targets[0];
  const rawSell = roundTargetPrice(Number(r.tradeSetup.exactSellPrice?.price || 0));
  const verifiedSellPrice =
    Number.isFinite(rawSell) && rawSell > currentPrice && rawSell >= minFloor
      ? rawSell
      : firstTarget.price;
  const buyBase =
    Number(r.tradeSetup.exactBuyPrice?.price) > 0 && Number(r.tradeSetup.exactBuyPrice?.price) < verifiedSellPrice
      ? Number(r.tradeSetup.exactBuyPrice.price)
      : currentPrice;

  r.tradeSetup.exactSellPrice = {
    price: verifiedSellPrice,
    triggerCondition:
      Number.isFinite(rawSell) && rawSell > currentPrice && r.tradeSetup.exactSellPrice?.triggerCondition
        ? r.tradeSetup.exactSellPrice.triggerCondition
        : `Book profits at ${formatPrice(verifiedSellPrice, currency)} above current market rate (${formatPrice(currentPrice, currency)}) near overhead Fibonacci resistance.`,
    expectedGain: formatGainPct(verifiedSellPrice, buyBase),
  };

  return r;
}

export function recalculateFibonacciAndTradeSetup(r: AnalysisResult): AnalysisResult {
  if (!r || !r.swingPoints?.A || !r.swingPoints?.B) {
    return verifyUpsideTargets(r);
  }

  const pA = Number(r.swingPoints.A.price);
  const pB = Number(r.swingPoints.B.price);

  if (r.priceAxisRef && r.priceAxisRef.top && r.priceAxisRef.bottom) {
    const ptTop = r.priceAxisRef.top;
    const ptBot = r.priceAxisRef.bottom;
    const diffP = ptBot.price - ptTop.price;
    if (diffP !== 0) {
      const getCenter = (box: number[]) => ((box[0] + box[2]) / 2) / 10;
      const topY = ptTop.yBox ? getCenter(ptTop.yBox) : ptTop.yPercent ?? 10;
      const botY = ptBot.yBox ? getCenter(ptBot.yBox) : ptBot.yPercent ?? 90;
      const diffY = botY - topY;
      const getExactY = (price: number) => topY + ((price - ptTop.price) / diffP) * diffY;
      r.swingPoints.A.yPercent = getExactY(pA);
      r.swingPoints.B.yPercent = getExactY(pB);
      if (r.supportResistance) {
        r.supportResistance.forEach((sr) => {
          sr.yPercent = getExactY(sr.price);
        });
      }
    }
  }

  const yA = Number(r.swingPoints.A.yPercent ?? 80);
  const yB = Number(r.swingPoints.B.yPercent ?? 20);
  const trend = r.trend;

  if (Number.isNaN(pA) || Number.isNaN(pB)) {
    return verifyUpsideTargets(r);
  }

  const currentPrice = Number(r.stockInfo?.currentPrice || pB);
  const ratios = [
    { level: '0%', r: 0 },
    { level: '23.6%', r: 0.236 },
    { level: '38.2%', r: 0.382 },
    { level: '50%', r: 0.5 },
    { level: '61.8%', r: 0.618 },
    { level: '78.6%', r: 0.786 },
    { level: '100%', r: 1 },
  ];

  r.fibLevels = ratios.map((item) => {
    let price: number;
    let yPercent: number;
    if (trend === 'DOWNTREND') {
      price = pB + (pA - pB) * item.r;
      yPercent = yB - (yB - yA) * item.r;
    } else {
      price = pB - (pB - pA) * item.r;
      yPercent = yB + (yA - yB) * item.r;
    }
    return {
      level: item.level,
      price: roundTargetPrice(price),
      yPercent: Math.round(yPercent * 100) / 100,
    };
  });

  const f0 = r.fibLevels.find((l) => l.level === '0%');
  const f382 = r.fibLevels.find((l) => l.level === '38.2%');
  const f50 = r.fibLevels.find((l) => l.level === '50%');
  const f618 = r.fibLevels.find((l) => l.level === '61.8%');
  const f100 = r.fibLevels.find((l) => l.level === '100%');

  if (f0 && f382 && f50 && f618 && f100) {
    r.tradeSetup = r.tradeSetup || ({} as AnalysisResult['tradeSetup']);
    const currency = r.stockInfo?.currency;

    if (trend !== 'DOWNTREND') {
      const lowZone = Math.min(f50.price, f382.price);
      const highZone = Math.max(f50.price, f382.price);
      r.tradeSetup.buyZone = {
        from: lowZone,
        to: highZone,
        confidence: r.tradeSetup.buyZone?.confidence || 'HIGH',
        reason:
          r.tradeSetup.buyZone?.reason ||
          `Pullback accumulation zone between 50% (${formatPrice(f50.price, currency)}) and 38.2% (${formatPrice(f382.price, currency)}).`,
      };

      const defaultSl = roundTargetPrice(f618.price * 0.985);
      r.tradeSetup.stopLoss = {
        price: Number(r.tradeSetup.stopLoss?.price) || defaultSl,
        reason:
          r.tradeSetup.stopLoss?.reason ||
          `Placed below the 61.8% Golden Ratio support (${formatPrice(f618.price, currency)}) to invalidate trend failure.`,
      };

      const buyRef =
        Number(r.tradeSetup.exactBuyPrice?.price) || roundTargetPrice((f382.price + f50.price) / 2);

      r.tradeSetup.exactBuyPrice = {
        price: buyRef,
        triggerCondition:
          r.tradeSetup.exactBuyPrice?.triggerCondition ||
          `Enter long near ${formatPrice(buyRef, currency)} upon bullish confirmation above VWAP / 38.2%-50% Fib confluence.`,
        confidence: r.tradeSetup.exactBuyPrice?.confidence || r.tradeSetup.buyZone.confidence || 'HIGH',
      };

      r.tradeSetup.holdUntil = r.tradeSetup.holdUntil || {
        price: f50.price,
        condition: `Hold position while price action remains supported above the 50% level (${formatPrice(f50.price, currency)}).`,
      };
    } else {
      const lowZone = Math.min(f382.price, f50.price);
      const highZone = Math.max(f382.price, f50.price);
      r.tradeSetup.buyZone = {
        from: lowZone,
        to: highZone,
        confidence: r.tradeSetup.buyZone?.confidence || 'MEDIUM',
        reason:
          r.tradeSetup.buyZone?.reason ||
          `Fibonacci retracement zone between 38.2% (${formatPrice(f382.price, currency)}) and 50% (${formatPrice(f50.price, currency)}).`,
      };

      const defaultSl = roundTargetPrice(Math.min(f0.price, currentPrice) * 0.975);
      r.tradeSetup.stopLoss = {
        price: Number(r.tradeSetup.stopLoss?.price) || defaultSl,
        reason:
          r.tradeSetup.stopLoss?.reason ||
          `Placed beyond key swing invalidation (${formatPrice(defaultSl, currency)}) to protect capital.`,
      };

      const buyRef = Number(r.tradeSetup.exactBuyPrice?.price) || f0.price;

      r.tradeSetup.exactBuyPrice = {
        price: buyRef,
        triggerCondition:
          r.tradeSetup.exactBuyPrice?.triggerCondition ||
          `Wait for base formation / bullish Supertrend flip near ${formatPrice(buyRef, currency)} before buying.`,
        confidence: r.tradeSetup.exactBuyPrice?.confidence || 'MEDIUM',
      };

      r.tradeSetup.holdUntil = r.tradeSetup.holdUntil || {
        price: f50.price,
        condition: `Watch resistance near ${formatPrice(f50.price, currency)}; confirm breakout for sustained upside continuation.`,
      };
    }
  }

  return verifyUpsideTargets(r);
}
