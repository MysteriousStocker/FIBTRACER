import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  Pause,
  Play,
  Zap,
  Upload,
  Globe,
  RefreshCw,
  LogOut,
  ArrowLeft,
  SlidersHorizontal,
} from 'lucide-react';
import { AuthViews, AuthUser } from './components/AuthViews';
import {
  LiveStockChart,
  LiveStockChartHandle,
  IndicatorToggles,
} from './components/LiveStockChart';
import { ScreenshotUploader } from './components/ScreenshotUploader';
import { AnalysisResults } from './components/AnalysisResults';
import { HistoryView } from './components/HistoryView';
import { AdminView } from './components/AdminView';
import { TermsModal, SEBI_DISCLAIMER_TEXT } from './components/TermsModal';
import {
  AnalysisResult,
  Candle,
  ChartIndicators,
  DEFAULT_SWING_PRO_CONFIG,
  HistoryItem,
  IndicatorSnapshot,
  LiveQuote,
  StockSearchResult,
  SwingProV3Config,
  Timeframe,
  computeAllIndicators,
  formatCompactNumber,
  formatPrice,
} from './utils/indicators';
import { ApiRequestError, safeFetchJson } from './utils/api';

type ActiveScreen = 'analyzer' | 'history' | 'compare' | 'admin' | 'restored';
type AnalyzerMode = 'search' | 'upload';

const QUICK_SYMBOLS: Array<{ symbol: string; label: string }> = [
  { symbol: 'RELIANCE.NS', label: 'RELIANCE.NS' },
  { symbol: 'TCS.NS', label: 'TCS.NS' },
  { symbol: '^NSEI', label: 'NIFTY 50' },
  { symbol: 'AAPL', label: 'AAPL' },
  { symbol: 'NVDA', label: 'NVDA' },
  { symbol: 'BTC-USD', label: 'BTC-USD' },
];

const TIMEFRAMES: Array<{ id: Timeframe; label: string }> = [
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '1h', label: '1H' },
  { id: '1d', label: '1D' },
  { id: '1wk', label: '1W' },
];

export default function App() {
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem('fibtracer_token'));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(Boolean(sessionStorage.getItem('fibtracer_token')));

  const [screen, setScreen] = useState<ActiveScreen>('analyzer');
  const [mode, setMode] = useState<AnalyzerMode>('search');
  const [termsOpen, setTermsOpen] = useState(false);

  // Search autocomplete state
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StockSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Active stock & live chart state
  const [activeSymbol, setActiveSymbol] = useState<string>('');
  const [timeframe, setTimeframe] = useState<Timeframe>('1d');
  const [quote, setQuote] = useState<LiveQuote | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [indicators, setIndicators] = useState<ChartIndicators | null>(null);
  const [snapshot, setSnapshot] = useState<IndicatorSnapshot | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState('');
  const [isLivePaused, setIsLivePaused] = useState(false);
  const [lastTickTime, setLastTickTime] = useState<string>('');

  // Indicator toggles (all 6 core indicators + Swing Pro V3 enabled by default)
  const [toggles, setToggles] = useState<IndicatorToggles>({
    ema20: true,
    ema50: true,
    ema200: true,
    supertrend: true,
    vwap: true,
    volumeSma: true,
    rsi: true,
    macd: true,
    swingProV3: true,
  });
  const [swingConfig, setSwingConfig] = useState<SwingProV3Config>(DEFAULT_SWING_PRO_CONFIG);
  const [swingSettingsOpen, setSwingSettingsOpen] = useState(false);

  // Gemini AI analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [analysisCooldown, setAnalysisCooldown] = useState(0);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  // Screenshot mode state
  const [uploadResult, setUploadResult] = useState<AnalysisResult | null>(null);

  // Restored history item state
  const [restoredItem, setRestoredItem] = useState<{ item: HistoryItem; parsed: AnalysisResult } | null>(null);

  const chartRef = useRef<LiveStockChartHandle | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const swingSettingsRef = useRef<HTMLDivElement | null>(null);
  const swingConfigRef = useRef<SwingProV3Config>(swingConfig);
  swingConfigRef.current = swingConfig;
  const candlesRef = useRef<Candle[]>(candles);
  candlesRef.current = candles;

  // Validate session on mount
  useEffect(() => {
    if (!token) {
      setUser(null);
      setAuthChecking(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await safeFetchJson<{ user: AuthUser }>('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
          skipSessionExpiredEvent: true,
        });
        if (!cancelled) {
          setUser(data.user);
        }
      } catch {
        if (!cancelled) {
          sessionStorage.removeItem('fibtracer_token');
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAuthenticated = (newToken: string, authUser: AuthUser) => {
    sessionStorage.setItem('fibtracer_token', newToken);
    setToken(newToken);
    setUser(authUser);
    setScreen('analyzer');
  };

  const handleSignOut = useCallback(() => {
    sessionStorage.removeItem('fibtracer_token');
    setToken(null);
    setUser(null);
    setActiveSymbol('');
    setCandles([]);
    setAnalysisResult(null);
    setUploadResult(null);
    setScreen('analyzer');
  }, []);

  useEffect(() => {
    const onExpired = () => {
      handleSignOut();
    };
    window.addEventListener('fibtracer:session-expired', onExpired);
    return () => window.removeEventListener('fibtracer:session-expired', onExpired);
  }, [handleSignOut]);

  // Close search dropdown & swing settings popover on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (swingSettingsRef.current && !swingSettingsRef.current.contains(e.target as Node)) {
        setSwingSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced global stock search
  useEffect(() => {
    if (!token || !query.trim() || query.trim().length < 1) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await safeFetchJson<{ quotes?: StockSearchResult[] }>(
          `/api/market/search?q=${encodeURIComponent(query.trim())}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        setSearchResults(data.quotes || []);
        setDropdownOpen(true);
      } catch {
        // ignore transient search network issues
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query, token]);

  const loadStockChart = useCallback(
    async (symbol: string, tf: Timeframe) => {
      if (!token || !symbol.trim()) return;
      const cleanSym = symbol.trim().toUpperCase();
      setActiveSymbol(cleanSym);
      setDropdownOpen(false);
      setChartLoading(true);
      setChartError('');
      setAnalysisError('');
      setAnalysisResult(null);

      try {
        const data = await safeFetchJson<any>(
          `/api/market/chart?symbol=${encodeURIComponent(cleanSym)}&interval=${encodeURIComponent(tf)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const loadedCandles: Candle[] = data.candles || [];
        setQuote(data.quote);
        setCandles(loadedCandles);
        if (loadedCandles.length > 0) {
          const computed = computeAllIndicators(loadedCandles, swingConfigRef.current);
          setIndicators(computed.indicators);
          setSnapshot(computed.snapshot);
        } else {
          setIndicators(data.indicators);
          setSnapshot(data.snapshot);
        }
        setLastTickTime(new Date().toLocaleTimeString());
      } catch (err: any) {
        setChartError(err.message || 'Could not load stock data.');
        setCandles([]);
        setIndicators(null);
        setSnapshot(null);
      } finally {
        setChartLoading(false);
      }
    },
    [token]
  );

  // Recompute Swing Pro V3 & related indicators immediately when user updates Swing settings
  useEffect(() => {
    if (candles.length === 0) return;
    const recomputed = computeAllIndicators(candles, swingConfig);
    setIndicators(recomputed.indicators);
    setSnapshot(recomputed.snapshot);
  }, [swingConfig]);

  // Real-time auto-refreshing ticker every 5 seconds
  useEffect(() => {
    if (!token || !activeSymbol || isLivePaused || screen !== 'analyzer' || mode !== 'search' || chartLoading) {
      return;
    }

    const intervalId = setInterval(async () => {
      try {
        const data = await safeFetchJson<{ quote: LiveQuote }>(
          `/api/market/quote?symbol=${encodeURIComponent(activeSymbol)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const fresh: LiveQuote = data.quote;
        if (!fresh || !fresh.price) return;

        setQuote(fresh);
        setLastTickTime(new Date().toLocaleTimeString());

        const prevCandles = candlesRef.current;
        if (prevCandles.length > 0) {
          const lastPrev = prevCandles[prevCandles.length - 1];
          const nextClose = fresh.price;
          const nextHigh = Math.max(lastPrev.high, fresh.price);
          const nextLow = Math.min(lastPrev.low, fresh.price);
          const nextVol = fresh.volume && fresh.volume > lastPrev.volume ? fresh.volume : lastPrev.volume;
          if (
            nextClose !== lastPrev.close ||
            nextHigh !== lastPrev.high ||
            nextLow !== lastPrev.low ||
            nextVol !== lastPrev.volume
          ) {
            const updated = [...prevCandles];
            updated[updated.length - 1] = {
              ...lastPrev,
              close: nextClose,
              high: nextHigh,
              low: nextLow,
              volume: nextVol,
            };
            const recomputed = computeAllIndicators(updated, swingConfigRef.current);
            setCandles(updated);
            setIndicators(recomputed.indicators);
            setSnapshot(recomputed.snapshot);
          }
        }
      } catch {
        // Silent retry on next tick
      }
    }, 5000);

    return () => clearInterval(intervalId);
  }, [token, activeSymbol, isLivePaused, screen, mode, chartLoading]);

  useEffect(() => {
    if (analysisCooldown <= 0) return;
    const timer = setInterval(() => {
      setAnalysisCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [analysisCooldown]);

  const handleRunAiAnalysis = async () => {
    if (!token || !activeSymbol || candles.length === 0 || analyzing || analysisCooldown > 0) return;
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const chartImage = chartRef.current?.takeSnapshot() || '';
      const data = await safeFetchJson<{ result: AnalysisResult }>('/api/analyze-stock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          symbol: activeSymbol,
          timeframe,
          chartImage,
          stockName: quote?.name,
          currency: quote?.currency,
          swingConfig,
        }),
      });
      setAnalysisResult(data.result);
    } catch (err: any) {
      if (
        err instanceof ApiRequestError &&
        err.status === 429 &&
        typeof err.retryAfterSeconds === 'number' &&
        err.retryAfterSeconds > 0
      ) {
        setAnalysisCooldown(Math.max(1, Math.ceil(err.retryAfterSeconds)));
      }
      setAnalysisError(err.message || 'Unexpected error running Gemini analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleIndicator = (key: keyof IndicatorToggles) => {
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderFooter = (isFixed: boolean) => (
    <>
      <footer
        className={
          isFixed
            ? 'fixed bottom-0 left-0 right-0 z-40 border-t border-[#E2D7C5] bg-[#F5EFE6]/95 backdrop-blur-md py-2.5 px-4 sm:px-6 text-stone-600 shadow-[0_-2px_10px_rgba(28,25,23,0.05)]'
            : 'border-t border-[#E2D7C5] bg-[#F5EFE6] py-4 px-4 sm:px-6 text-stone-600'
        }
      >
        <div className="max-w-[1360px] mx-auto space-y-1">
          <p className="text-[11px] text-stone-700 leading-snug">
            {SEBI_DISCLAIMER_TEXT}
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-stone-600">
            <span>&copy; 2026 FibTracer. Not a SEBI-Registered Platform · Educational Research Terminal.</span>
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="text-amber-800 hover:text-amber-900 underline font-semibold whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
          </div>
        </div>
      </footer>
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </>
  );

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F5EFE6] flex items-center justify-center text-stone-600 text-sm pb-28">
        Verifying session...
        {renderFooter(true)}
      </div>
    );
  }

  if (!token || !user) {
    return (
      <>
        <AuthViews onAuthenticated={handleAuthenticated} />
        {renderFooter(true)}
      </>
    );
  }

  const isAdmin = user.email === 'anandsagaidavid@gmail.com';
  const currency = quote?.currency || 'USD';
  const isPositive = (quote?.change ?? 0) >= 0;

  return (
    <div className="min-h-screen bg-[#F5EFE6] text-stone-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#F5EFE6]/95 backdrop-blur-md border-b border-[#E2D7C5] px-6 py-3.5">
        <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            onClick={() => setScreen('analyzer')}
            className="text-lg font-display font-bold tracking-tight text-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            FibTracer
          </button>

          {/* Zone 2: Concise single-line Navigation Links */}
          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              onClick={() => setScreen('analyzer')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                screen === 'analyzer'
                  ? 'text-stone-900 underline underline-offset-8 decoration-amber-600'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Analyzer
            </button>
            <button
              onClick={() => setScreen('history')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                screen === 'history' || screen === 'restored'
                  ? 'text-stone-900 underline underline-offset-8 decoration-amber-600'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              History
            </button>
            <button
              onClick={() => setScreen('compare')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                screen === 'compare'
                  ? 'text-stone-900 underline underline-offset-8 decoration-amber-600'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Compare
            </button>
            {isAdmin && (
              <button
                onClick={() => setScreen('admin')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  screen === 'admin'
                    ? 'text-amber-700 underline underline-offset-8 decoration-amber-600'
                    : 'text-amber-700/80 hover:text-amber-800'
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          {/* Zone 3: Single Primary Account Action */}
          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs text-stone-600 truncate max-w-[140px]">
              {user.username}
            </span>
            <button
              onClick={handleSignOut}
              className="px-3.5 py-1.5 rounded-lg border border-[#D6C7B2] bg-[#FBF8F3] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6">
        {screen === 'admin' && isAdmin && (
          <AdminView token={token} onBack={() => setScreen('analyzer')} />
        )}

        {(screen === 'history' || screen === 'compare') && (
          <HistoryView
            token={token}
            initialCompareMode={screen === 'compare'}
            onBack={() => setScreen('analyzer')}
            onSelectHistoryItem={(item, parsed) => {
              setRestoredItem({ item, parsed });
              setScreen('restored');
            }}
          />
        )}

        {screen === 'restored' && restoredItem && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-4">
              <div>
                <h2 className="text-lg font-display font-bold text-stone-900">
                  {restoredItem.item.stock_name || restoredItem.parsed.stockInfo?.name || 'Saved Analysis'}
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  {restoredItem.item.symbol || restoredItem.parsed.stockInfo?.symbol || '—'} ·{' '}
                  {restoredItem.item.timeframe || restoredItem.parsed.stockInfo?.timeframe || '1D'} · Saved{' '}
                  {new Date(restoredItem.item.timestamp).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {restoredItem.item.symbol && restoredItem.item.mode !== 'upload' && (
                  <button
                    onClick={() => {
                      const sym = restoredItem.item.symbol!;
                      const tfRaw = (restoredItem.item.timeframe || '1d').toLowerCase() as Timeframe;
                      const validTf: Timeframe = ['5m', '15m', '1h', '1d', '1wk'].includes(tfRaw) ? tfRaw : '1d';
                      setMode('search');
                      setTimeframe(validTf);
                      setQuery(sym);
                      setScreen('analyzer');
                      loadStockChart(sym, validTf);
                    }}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Open Live Chart
                  </button>
                )}
                <button
                  onClick={() => setScreen('history')}
                  className="px-4 py-2 rounded-lg border border-[#D6C7B2] bg-[#F5EFE6] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to History</span>
                </button>
              </div>
            </div>

            {restoredItem.item.image && (
              <div className="bg-[#0B1120] border border-[#D6C7B2] rounded-xl overflow-hidden">
                <img
                  src={restoredItem.item.image}
                  alt={restoredItem.item.stock_name || 'Analyzed Chart'}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[520px] object-contain mx-auto"
                />
              </div>
            )}

            <AnalysisResults result={restoredItem.parsed} />
          </div>
        )}

        {screen === 'analyzer' && (
          <div className="space-y-6">
            {/* Workspace Control Row: Global Search Bar + Mode Toggle */}
            <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-display font-bold text-stone-900 text-balance">
                    Worldwide Stock &amp; Fibonacci AI Terminal
                  </h1>
                  <p className="text-sm text-stone-600 mt-0.5">
                    Search any global stock, index, or crypto for live multi-indicator charts and exact Buy &amp; Sell targets.
                  </p>
                </div>

                {/* Mode Switcher */}
                <div className="inline-flex items-center p-1 rounded-lg bg-[#EFE6D8] border border-[#D6C7B2] self-start lg:self-auto">
                  <button
                    onClick={() => setMode('search')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      mode === 'search'
                        ? 'bg-amber-600 text-white font-semibold shadow-xs'
                        : 'text-stone-700 hover:text-stone-900'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Global Stock Search</span>
                  </button>
                  <button
                    onClick={() => setMode('upload')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      mode === 'upload'
                        ? 'bg-amber-600 text-white font-semibold shadow-xs'
                        : 'text-stone-700 hover:text-stone-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Chart</span>
                  </button>
                </div>
              </div>

              {mode === 'search' && (
                <div className="space-y-3">
                  <div ref={searchBoxRef} className="relative">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (searchResults.length > 0 && dropdownOpen) {
                          const first = searchResults[0];
                          setQuery(first.symbol);
                          loadStockChart(first.symbol, timeframe);
                        } else if (query.trim()) {
                          loadStockChart(query.trim(), timeframe);
                        }
                      }}
                      className="flex gap-2.5"
                    >
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setDropdownOpen(true);
                          }}
                          onFocus={() => {
                            if (searchResults.length > 0) setDropdownOpen(true);
                          }}
                          placeholder="Type any worldwide stock or ticker (e.g. RELIANCE.NS, AAPL, TSLA, TCS, NVDA, BTC-USD)..."
                          className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#F5EFE6] border border-[#D6C7B2] text-sm text-stone-900 placeholder-stone-500 focus:outline-none focus:border-amber-600 transition-colors"
                        />
                        {searching && (
                          <RefreshCw className="w-4 h-4 text-amber-700 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={!query.trim() || chartLoading}
                        className="px-5 py-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-xs tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Load Chart
                      </button>
                    </form>

                    {dropdownOpen && searchResults.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-[#FBF8F3] border border-[#D6C7B2] rounded-xl shadow-xl z-30 max-h-72 overflow-y-auto divide-y divide-[#E2D7C5]">
                        {searchResults.map((item) => (
                          <button
                            key={item.symbol}
                            type="button"
                            onClick={() => {
                              setQuery(item.symbol);
                              loadStockChart(item.symbol, timeframe);
                            }}
                            className="w-full px-4 py-2.5 text-left hover:bg-[#EFE6D8] flex items-center justify-between gap-4 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-num font-semibold text-sm text-amber-700 mr-2.5">
                                {item.symbol}
                              </span>
                              <span className="text-sm text-stone-900 truncate">{item.name}</span>
                            </div>
                            <span className="text-xs text-stone-600 shrink-0">
                              {item.exchange} · {item.type}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-stone-600 mr-1">Quick Markets:</span>
                    {QUICK_SYMBOLS.map((q) => (
                      <button
                        key={q.symbol}
                        onClick={() => {
                          setQuery(q.symbol);
                          loadStockChart(q.symbol, timeframe);
                        }}
                        className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          activeSymbol === q.symbol
                            ? 'bg-amber-100 border-amber-500/60 text-amber-900 font-semibold'
                            : 'bg-[#F5EFE6] border-[#D6C7B2] text-stone-700 hover:border-stone-500'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* SEARCH MODE BODY */}
            {mode === 'search' && (
              <>
                {!activeSymbol && !chartLoading && (
                  <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-10 text-center space-y-4">
                    <h2 className="text-lg font-display font-semibold text-stone-900">
                      Every Global Stock Ready at Your Fingertips
                    </h2>
                    <p className="text-sm text-stone-600 max-w-xl mx-auto leading-relaxed">
                      Enter any company name or ticker symbol above to pull live streaming OHLCV candles, plot RSI, MACD, EMA 20/50/200, Supertrend, VWAP &amp; Volume SMA, and run Gemini AI for Fibonacci retracement and exact Buy &amp; Sell prices.
                    </p>
                  </div>
                )}

                {chartError && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
                    {chartError}
                  </div>
                )}

                {chartLoading && (
                  <div className="space-y-4">
                    <div className="h-24 rounded-xl bg-[#FBF8F3] border border-[#E2D7C5] animate-pulse" />
                    <div className="h-[460px] rounded-xl bg-[#FBF8F3] border border-[#E2D7C5] animate-pulse" />
                  </div>
                )}

                {!chartLoading && activeSymbol && candles.length > 0 && indicators && (
                  <div className="space-y-5">
                    {/* Live Ticker Header + Timeframes + Run Gemini CTA */}
                    <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="text-xl font-display font-bold text-stone-900">
                            {quote?.name || activeSymbol}
                          </h2>
                          <span className="font-mono-num text-xs text-stone-600">
                            {quote?.symbol} · {quote?.exchange}
                          </span>
                          {/* Real streaming indicator ONLY while active */}
                          <span className="inline-flex items-center gap-1.5 text-xs text-stone-600">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isLivePaused ? 'bg-stone-400' : 'bg-emerald-600'
                              }`}
                            />
                            <span>{isLivePaused ? 'Paused' : `Live 5s · ${lastTickTime}`}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline gap-4 pt-1">
                          <span className="text-3xl font-mono-num font-bold text-stone-900">
                            {formatPrice(quote?.price, currency)}
                          </span>
                          <span
                            className={`text-sm font-mono-num font-semibold ${
                              isPositive ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {isPositive ? '+' : ''}
                            {quote?.change?.toFixed(2)} ({isPositive ? '+' : ''}
                            {quote?.changePercent?.toFixed(2)}%)
                          </span>
                          <span className="text-xs text-stone-600 font-mono-num">
                            H: {formatPrice(quote?.dayHigh, currency)} · L: {formatPrice(quote?.dayLow, currency)} · Vol:{' '}
                            {formatCompactNumber(quote?.volume)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {/* Timeframe Selector */}
                        <div className="inline-flex items-center p-1 rounded-lg bg-[#EFE6D8] border border-[#D6C7B2]">
                          {TIMEFRAMES.map((tf) => (
                            <button
                              key={tf.id}
                              onClick={() => {
                                setTimeframe(tf.id);
                                loadStockChart(activeSymbol, tf.id);
                              }}
                              className={`px-3 py-1.5 rounded-md text-xs font-mono-num font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                timeframe === tf.id
                                  ? 'bg-[#FBF8F3] text-amber-800 font-semibold shadow-xs'
                                  : 'text-stone-600 hover:text-stone-900'
                              }`}
                            >
                              {tf.label}
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={() => setIsLivePaused(!isLivePaused)}
                          className="px-3 py-2 rounded-lg border border-[#D6C7B2] bg-[#F5EFE6] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          {isLivePaused ? <Play className="w-3.5 h-3.5 text-emerald-700" /> : <Pause className="w-3.5 h-3.5 text-amber-700" />}
                          <span>{isLivePaused ? 'Resume Live' : 'Pause Live'}</span>
                        </button>

                        <button
                          onClick={handleRunAiAnalysis}
                          disabled={analyzing || analysisCooldown > 0}
                          className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Zap className="w-4 h-4" />
                          <span>
                            {analyzing
                              ? 'Analysing Indicators & Fib...'
                              : analysisCooldown > 0
                                ? `Rate Limited · Retry in ${analysisCooldown}s`
                                : 'Analyse with Gemini AI'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Indicator Layer Toggles */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-stone-600 mr-1 font-medium">Indicators:</span>
                      {(
                        [
                          ['swingProV3', 'Swing Pro V3'],
                          ['ema20', 'EMA 20'],
                          ['ema50', 'EMA 50'],
                          ['ema200', 'EMA 200'],
                          ['supertrend', 'Supertrend'],
                          ['vwap', 'VWAP'],
                          ['volumeSma', 'Volume SMA'],
                          ['rsi', 'RSI (14)'],
                          ['macd', 'MACD'],
                        ] as Array<[keyof IndicatorToggles, string]>
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          onClick={() => toggleIndicator(key)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            toggles[key]
                              ? key === 'swingProV3'
                                ? 'bg-lime-100 border-lime-500/60 text-lime-900 font-semibold'
                                : 'bg-amber-100 border-amber-500/50 text-amber-900 font-semibold'
                              : 'bg-[#FBF8F3] border-[#E2D7C5] text-stone-500 hover:text-stone-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}

                      <div ref={swingSettingsRef} className="relative">
                        <button
                          type="button"
                          onClick={() => setSwingSettingsOpen((prev) => !prev)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            swingSettingsOpen
                              ? 'bg-amber-100 border-amber-500/50 text-amber-900 font-semibold'
                              : 'bg-[#FBF8F3] border-[#E2D7C5] text-stone-700 hover:border-stone-500'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Swing Settings</span>
                        </button>

                        {swingSettingsOpen && (
                          <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 bg-[#FBF8F3] border border-[#D6C7B2] rounded-xl shadow-2xl p-4 z-30 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-stone-900">
                                NSE Daily Swing Pro V3
                              </span>
                              <button
                                type="button"
                                onClick={() => setSwingConfig(DEFAULT_SWING_PRO_CONFIG)}
                                className="text-[11px] text-amber-700 hover:text-amber-800 font-medium cursor-pointer"
                              >
                                Reset Defaults
                              </button>
                            </div>

                            <label className="flex items-center justify-between gap-2 py-1 text-xs text-stone-700 cursor-pointer">
                              <span>Volume Filter (Vol &gt; SMA 20)</span>
                              <input
                                type="checkbox"
                                checked={swingConfig.useVolume}
                                onChange={(e) =>
                                  setSwingConfig((prev) => ({ ...prev, useVolume: e.target.checked }))
                                }
                                className="accent-amber-600 w-4 h-4 cursor-pointer"
                              />
                            </label>

                            <div className="grid grid-cols-2 gap-2.5 text-xs">
                              <label className="space-y-1">
                                <span className="text-stone-600 block">EMA Fast</span>
                                <input
                                  type="number"
                                  min={2}
                                  max={100}
                                  value={swingConfig.fastLength}
                                  onChange={(e) =>
                                    setSwingConfig((prev) => ({
                                      ...prev,
                                      fastLength: Math.max(2, Number(e.target.value) || 20),
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-md bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 font-mono-num focus:outline-none focus:border-amber-600"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-stone-600 block">EMA Slow</span>
                                <input
                                  type="number"
                                  min={5}
                                  max={250}
                                  value={swingConfig.slowLength}
                                  onChange={(e) =>
                                    setSwingConfig((prev) => ({
                                      ...prev,
                                      slowLength: Math.max(5, Number(e.target.value) || 50),
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-md bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 font-mono-num focus:outline-none focus:border-amber-600"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-stone-600 block">Pullback Lookback</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={30}
                                  value={swingConfig.pullbackLookback}
                                  onChange={(e) =>
                                    setSwingConfig((prev) => ({
                                      ...prev,
                                      pullbackLookback: Math.max(1, Number(e.target.value) || 5),
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-md bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 font-mono-num focus:outline-none focus:border-amber-600"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-stone-600 block">Cooldown Bars</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={swingConfig.cooldown}
                                  onChange={(e) =>
                                    setSwingConfig((prev) => ({
                                      ...prev,
                                      cooldown: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-md bg-[#F5EFE6] border border-[#D6C7B2] text-stone-900 font-mono-num focus:outline-none focus:border-amber-600"
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {analysisError && (
                      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-3">
                        <span>{analysisError}</span>
                        {analysisCooldown > 0 && (
                          <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded-md bg-rose-100 text-rose-800">
                            Ready in {analysisCooldown}s
                          </span>
                        )}
                      </div>
                    )}

                    {/* Live Multi-Pane Candlestick + Indicator + Fibonacci Chart (Colors Preserved Dark) */}
                    <div className="relative">
                      <LiveStockChart
                        ref={chartRef}
                        symbol={activeSymbol}
                        interval={timeframe}
                        currency={currency}
                        candles={candles}
                        indicators={indicators}
                        toggles={toggles}
                        analysisResult={analysisResult}
                      />
                      {analyzing && (
                        <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs rounded-xl flex flex-col items-center justify-center gap-3 z-20">
                          <div className="w-10 h-10 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
                          <div className="text-sm font-medium text-amber-300">
                            Computing Fibonacci &amp; 6-Indicator Confluence with Gemini...
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Results Panel */}
                    {analysisResult && (
                      <AnalysisResults result={analysisResult} snapshot={snapshot} />
                    )}
                  </div>
                )}
              </>
            )}

            {/* OPTIONAL SCREENSHOT UPLOAD MODE BODY */}
            {mode === 'upload' && (
              <div className="space-y-6">
                <ScreenshotUploader
                  token={token}
                  onAnalysisComplete={(res) => {
                    setUploadResult(res);
                  }}
                />
                {uploadResult && <AnalysisResults result={uploadResult} />}
              </div>
            )}
          </div>
        )}
      </main>

      {renderFooter(false)}
    </div>
  );
}
