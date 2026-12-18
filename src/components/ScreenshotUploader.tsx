import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, RotateCcw, Zap } from 'lucide-react';
import { AnalysisResult, formatPrice, recalculateFibonacciAndTradeSetup } from '../utils/indicators';
import { ApiRequestError, safeFetchJson } from '../utils/api';

interface ScreenshotUploaderProps {
  token: string;
  onAnalysisComplete: (result: AnalysisResult, image: string) => void;
}

const FIB_COLORS: Record<string, string> = {
  '0%': '#64748b',
  '23.6%': '#3b82f6',
  '38.2%': '#10b981',
  '50%': '#f59e0b',
  '61.8%': '#d97706',
  '78.6%': '#ef4444',
  '100%': '#64748b',
};

const VISION_PROMPT = `You are an expert global stock market technical analyst specializing in Fibonacci Retracement and multi-indicator confluence.

Analyze this stock chart screenshot carefully and apply this exact methodology:
1. Determine dominant trend: UPTREND, DOWNTREND, or SIDEWAYS.
2. SIDEWAYS -> tradable:false.
3. Identify the most recent COMPLETED swing move (actual candle wicks/bodies, not Y-axis min/max).
4. UPTREND: A = swing LOW, B = swing HIGH. DOWNTREND: A = swing HIGH, B = swing LOW.
5. Provide "priceAxisRef" with two clearly visible Y-axis price labels ("top" and "bottom") and bounding boxes [ymin, xmin, ymax, xmax] (0-1000).
6. Apply Fibonacci levels: 0%, 23.6%, 38.2%, 50%, 61.8%, 78.6%, 100%.
7. Provide exact Buy price ("exactBuyPrice") and exact Sell price ("exactSellPrice" strictly higher than currentPrice) alongside buyZone (38.2% to 50%), stopLoss (beyond 61.8%), up to 3 ascending profit targets ("targets", AT MOST 3 targets, ALL strictly higher than currentPrice), holdUntil, indicatorSignals (from any visible EMAs/RSI/MACD/VWAP/Volume/Supertrend on the screenshot), and supportResistance.

Return ONLY valid raw JSON (no markdown, no backticks):
{"trend":"UPTREND","tradable":true,"stockInfo":{"name":"STOCK NAME","symbol":"TICKER","currency":"INR","timeframe":"1D","currentPrice":108.3},"priceAxisRef":{"top":{"price":120,"yBox":[100,900,120,950]},"bottom":{"price":80,"yBox":[900,900,920,950]}},"swingPoints":{"A":{"label":"Swing Low","price":89,"yPercent":85},"B":{"label":"Swing High","price":117,"yPercent":45}},"swingDurationBars":35,"tradeSetup":{"exactBuyPrice":{"price":104.5,"triggerCondition":"Enter at 38.2%-50% Fibonacci support confluence","confidence":"HIGH"},"exactSellPrice":{"price":117,"triggerCondition":"Book profits at prior swing high / 0% resistance","expectedGain":"+11.9%"},"buyZone":{"from":103,"to":106.3,"confidence":"HIGH","reason":"Confluence of 38.2% to 50% retracement"},"stopLoss":{"price":98.2,"reason":"Below 61.8% Fibonacci level"},"targets":[{"label":"Target 1","price":117,"gain":"+8%","expectedTimePeriod":"8-12 trading days"}],"holdUntil":{"price":103,"condition":"Hold above 50% level"}},"indicatorSignals":{"rsi":"Neutral-bullish momentum","macd":"Positive histogram","emaAlignment":"Above short-term averages","supertrend":"Bullish support","vwap":"Trading above VWAP","volumeSma":"Steady volume","overallBias":"BULLISH"},"supportResistance":[{"type":"SUPPORT","price":89,"strength":"STRONG","timeframe":"Daily","yPercent":85}],"analysis":{"character":"Pullback testing breakout zone","confluence":"Hovering near 38.2% support","recommendation":"BUY","summary":"Consider accumulation near exact buy price with stop below 61.8%."}}`;

export const ScreenshotUploader: React.FC<ScreenshotUploaderProps> = ({ token, onAnalysisComplete }) => {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [compressInfo, setCompressInfo] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (PNG, JPG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = String(e.target?.result || '');
      setImageSrc(dataUrl);
      setFileName(file.name || 'Chart Screenshot');
      setResult(null);
      setError('');
      setCompressInfo('');
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !imageSrc) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      if (!result) return;

      const W = cv.width;
      const H = cv.height;
      const currency = result.stockInfo?.currency || 'INR';

      if (!result.tradable) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(0, 0, W, H);
        const fs = Math.max(18, W / 30);
        ctx.font = `bold ${fs}px monospace`;
        ctx.fillStyle = '#f59e0b';
        ctx.textAlign = 'center';
        ctx.fillText('SIDEWAYS MARKET — Fibonacci Not Applicable', W / 2, H / 2 - fs / 2);
        ctx.textAlign = 'left';
        return;
      }

      const xStart = W * 0.03;
      const xEnd = W * 0.91;
      const p0 = result.fibLevels?.find((l) => l.level === '0%');
      const p100 = result.fibLevels?.find((l) => l.level === '100%');
      const getExactY = (price: number, origY: number) => {
        if (
          p0?.price != null &&
          p100?.price != null &&
          p0.price !== p100.price &&
          p0.yPercent != null &&
          p100.yPercent != null
        ) {
          const ratio = (price - p0.price) / (p100.price - p0.price);
          const yPct = p0.yPercent + ratio * (p100.yPercent - p0.yPercent);
          return (yPct / 100) * H;
        }
        return origY;
      };

      const f382 = result.fibLevels?.find((l) => l.level === '38.2%');
      const f50 = result.fibLevels?.find((l) => l.level === '50%');
      if (f382?.yPercent != null && f50?.yPercent != null) {
        const y1 = getExactY(f382.price, (f382.yPercent / 100) * H);
        const y2 = getExactY(f50.price, (f50.yPercent / 100) * H);
        const topY = Math.min(y1, y2);
        const botY = Math.max(y1, y2);
        ctx.fillStyle = 'rgba(16,185,129,0.12)';
        ctx.fillRect(xStart, topY, xEnd - xStart, botY - topY);
      }

      (result.fibLevels || []).forEach((lv) => {
        if (lv.yPercent == null) return;
        const y = getExactY(lv.price, (lv.yPercent / 100) * H);
        const c = FIB_COLORS[lv.level] || '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(xStart, y);
        ctx.lineTo(xEnd, y);
        ctx.strokeStyle = c;
        ctx.lineWidth = lv.level === '61.8%' ? 2.5 : 1.5;
        ctx.setLineDash(lv.level === '61.8%' ? [] : [8, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        const fs = Math.max(10, W / 95);
        ctx.font = `bold ${fs}px monospace`;
        const lbl = `${lv.level} ${formatPrice(lv.price, currency)}`;
        const tw = ctx.measureText(lbl).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(xEnd - tw - 14, y - fs - 3, tw + 10, fs + 8);
        ctx.fillStyle = c;
        ctx.fillText(lbl, xEnd - tw - 9, y - 1);
      });

      // Exact Buy & Exact Sell markers on uploaded chart
      const buyP = result.tradeSetup?.exactBuyPrice?.price;
      const sellP = result.tradeSetup?.exactSellPrice?.price;
      if (buyP) {
        const y = getExactY(buyP, H * 0.6);
        ctx.beginPath();
        ctx.moveTo(xStart, y);
        ctx.lineTo(xEnd, y);
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#10B981';
        ctx.font = `bold ${Math.max(11, W / 85)}px monospace`;
        ctx.fillText(`EXACT BUY ${formatPrice(buyP, currency)}`, xStart + 8, y - 5);
      }
      if (sellP) {
        const y = getExactY(sellP, H * 0.3);
        ctx.beginPath();
        ctx.moveTo(xStart, y);
        ctx.lineTo(xEnd, y);
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#3B82F6';
        ctx.font = `bold ${Math.max(11, W / 85)}px monospace`;
        ctx.fillText(`EXACT SELL ${formatPrice(sellP, currency)}`, xStart + 8, y - 5);
      }
    };
    img.src = imageSrc;
  }, [imageSrc, result]);

  const compressImage = (src: string): Promise<{ b64: string; mt: string }> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const MAX_W = 800;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > MAX_W) {
          h = Math.round((h * MAX_W) / w);
          w = MAX_W;
        }
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d')?.drawImage(img, 0, 0, w, h);
        const compressed = cv.toDataURL('image/jpeg', 0.7);
        const compB64 = compressed.split(',')[1];
        const origKB = Math.round((src.split(',')[1]?.length || 0) * 0.75 / 1024);
        const compKB = Math.round((compB64.length * 0.75) / 1024);
        setCompressInfo(`Compressed: ${origKB}KB → ${compKB}KB (${w}×${h}px)`);
        resolve({ b64: compB64, mt: 'image/jpeg' });
      };
      img.src = src;
    });

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const analyzeScreenshot = async () => {
    if (!imageSrc || loading || cooldownSeconds > 0) return;
    setLoading(true);
    setError('');
    try {
      const { b64, mt } = await compressImage(imageSrc);
      const data = await safeFetchJson<{ text?: string }>('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ b64, mt, prompt: VISION_PROMPT }),
      });
      const match = String(data.text || '').match(/\{[\s\S]*\}/);
      if (!match) throw new Error('Could not parse analysis layout from screenshot.');
      const parsed = recalculateFibonacciAndTradeSetup(JSON.parse(match[0]));
      setResult(parsed);
      onAnalysisComplete(parsed, imageSrc);
    } catch (err: any) {
      if (
        err instanceof ApiRequestError &&
        err.status === 429 &&
        typeof err.retryAfterSeconds === 'number' &&
        err.retryAfterSeconds > 0
      ) {
        setCooldownSeconds(Math.max(1, Math.ceil(err.retryAfterSeconds)));
      }
      setError(err.message || 'Failed to analyze chart screenshot.');
    } finally {
      setLoading(false);
    }
  };

  if (!imageSrc) {
    return (
      <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-8">
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
          }}
          className={`border-2 border-dashed rounded-xl py-14 px-6 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-amber-600 bg-amber-500/10'
              : 'border-[#D6C7B2] hover:border-amber-600/60 bg-[#F5EFE6]'
          }`}
        >
          <UploadCloud className="w-10 h-10 text-amber-700 mx-auto mb-3" />
          <h3 className="text-base font-display font-semibold text-stone-900 mb-1">
            Upload Chart Screenshot (Optional Mode)
          </h3>
          <p className="text-sm text-stone-600 mb-4">
            Drop a TradingView, Zerodha Kite, or NSE chart image (PNG, JPG, WebP)
          </p>
          <span className="inline-block px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs tracking-wide transition-colors">
            Select Chart Image
          </span>
        </div>
        {error && (
          <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {error}
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 text-sm">
          <span className="font-medium text-stone-900 truncate max-w-[260px]">{fileName}</span>
          {compressInfo && <span className="text-xs text-stone-600 font-mono-num">{compressInfo}</span>}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setImageSrc(null);
              setResult(null);
              setError('');
            }}
            className="px-3.5 py-2 rounded-lg border border-[#D6C7B2] bg-[#F5EFE6] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Screenshot</span>
          </button>
          <button
            onClick={analyzeScreenshot}
            disabled={loading || cooldownSeconds > 0}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {loading
                ? 'Analysing...'
                : cooldownSeconds > 0
                  ? `Retry in ${cooldownSeconds}s`
                  : 'Analyse Screenshot'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          {cooldownSeconds > 0 && (
            <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded-md bg-rose-100 text-rose-800">
              Ready in {cooldownSeconds}s
            </span>
          )}
        </div>
      )}

      <div className="relative bg-[#0B1120] border border-[#D6C7B2] rounded-xl overflow-hidden">
        <canvas ref={canvasRef} className="w-full block h-auto" />
        {loading && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
            <div className="text-sm font-medium text-amber-300">
              Running Gemini Vision &amp; Fibonacci Calibration...
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
