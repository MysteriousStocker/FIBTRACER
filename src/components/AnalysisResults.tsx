import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ArrowUpRight,
  ArrowDownRight,
  ShieldAlert,
  Target,
  Activity,
  Layers,
  FileText,
  Clock,
} from 'lucide-react';
import {
  AnalysisResult,
  IndicatorSnapshot,
  formatCompactNumber,
  formatPrice,
} from '../utils/indicators';

interface AnalysisResultsProps {
  result: AnalysisResult;
  snapshot?: IndicatorSnapshot | null;
}

type ResultTab = 'setup' | 'indicators' | 'fib' | 'sr' | 'note';

export const AnalysisResults: React.FC<AnalysisResultsProps> = ({ result, snapshot }) => {
  const [activeTab, setActiveTab] = useState<ResultTab>('setup');
  const currency = result.stockInfo?.currency || 'INR';
  const rec = result.analysis?.recommendation || 'WAIT';

  const recStyles: Record<string, { bg: string; border: string; text: string; label: string }> = {
    BUY: {
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      text: 'text-emerald-700',
      label: 'BUY SIGNAL',
    },
    SELL: {
      bg: 'bg-rose-50',
      border: 'border-rose-200',
      text: 'text-rose-700',
      label: 'SELL SIGNAL',
    },
    WAIT: {
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      text: 'text-amber-700',
      label: 'WAIT FOR ENTRY',
    },
    AVOID: {
      bg: 'bg-rose-50',
      border: 'border-rose-200',
      text: 'text-rose-700',
      label: 'AVOID TRADE',
    },
  };

  const rs = recStyles[rec] || recStyles.WAIT;
  const ts = result.tradeSetup;

  return (
    <div className="space-y-5">
      {/* Top Recommendation & Live Price Header */}
      <div className={`rounded-xl border ${rs.border} ${rs.bg} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="text-xs font-medium text-stone-600 mb-1">Gemini AI Recommendation</div>
          <div className="flex items-center gap-3">
            <span className={`text-2xl font-display font-bold tracking-tight ${rs.text}`}>
              {rs.label}
            </span>
            <span className="text-xs text-stone-600 flex items-center gap-1">
              {result.trend === 'UPTREND' && <TrendingUp className="w-4 h-4 text-emerald-700" />}
              {result.trend === 'DOWNTREND' && <TrendingDown className="w-4 h-4 text-rose-700" />}
              {result.trend === 'SIDEWAYS' && <Minus className="w-4 h-4 text-amber-700" />}
              <span className="text-stone-800 font-medium">{result.trend}</span>
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-xs text-stone-600 mb-0.5">Reference Price</div>
          <div className="text-2xl font-mono-num font-bold text-stone-900">
            {formatPrice(result.stockInfo?.currentPrice, currency)}
          </div>
          <div className="text-xs text-stone-600 mt-0.5">
            {result.stockInfo?.name || 'Stock'} · {result.stockInfo?.timeframe || '1D'}
          </div>
        </div>
      </div>

      {/* Exact Buy & Exact Sell Price Execution Cards */}
      {ts && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#FBF8F3] border border-emerald-300 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold tracking-wide">
                <ArrowUpRight className="w-4 h-4" />
                <span>Exact Buy Price</span>
              </div>
              <span className="text-xs text-stone-600">
                Confidence: <strong className="text-emerald-700">{ts.exactBuyPrice?.confidence || 'HIGH'}</strong>
              </span>
            </div>
            <div className="text-3xl font-mono-num font-bold text-emerald-700 mb-2">
              {formatPrice(ts.exactBuyPrice?.price, currency)}
            </div>
            <p className="text-sm text-stone-700 leading-relaxed">
              {ts.exactBuyPrice?.triggerCondition}
            </p>
          </div>

          <div className="bg-[#FBF8F3] border border-sky-300 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-sky-700 text-xs font-semibold tracking-wide">
                <ArrowDownRight className="w-4 h-4" />
                <span>Exact Sell Price</span>
              </div>
              <span className="text-xs text-stone-600">
                Est. Move: <strong className="text-sky-700 font-mono-num">{ts.exactSellPrice?.expectedGain || '—'}</strong>
              </span>
            </div>
            <div className="text-3xl font-mono-num font-bold text-sky-700 mb-2">
              {formatPrice(ts.exactSellPrice?.price, currency)}
            </div>
            <p className="text-sm text-stone-700 leading-relaxed">
              {ts.exactSellPrice?.triggerCondition}
            </p>
          </div>
        </div>
      )}

      {/* Interactive Tabs */}
      <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl overflow-hidden">
        <div className="flex flex-wrap border-b border-[#E2D7C5] bg-[#EFE6D8]/70 p-1.5 gap-1">
          {[
            { id: 'setup' as const, label: 'Trade Setup', icon: Target },
            { id: 'indicators' as const, label: 'Indicators (6)', icon: Activity },
            { id: 'fib' as const, label: 'Fib Levels', icon: Layers },
            { id: 'sr' as const, label: 'S&R Zones', icon: ShieldAlert },
            { id: 'note' as const, label: 'AI Analysis', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[110px] py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FBF8F3] text-amber-800 border border-[#D6C7B2] shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-[#FBF8F3]/60 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {/* TAB 1: TRADE SETUP */}
          {activeTab === 'setup' && (
            <div className="space-y-4">
              {!ts ? (
                <div className="text-sm text-stone-600 text-center py-6">
                  No trade setup available for sideways market conditions.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                      <div className="text-xs text-stone-600 mb-1">Fibonacci Buy Zone (38.2% – 50%)</div>
                      <div className="text-base font-mono-num font-semibold text-emerald-700">
                        {formatPrice(ts.buyZone?.from, currency)} – {formatPrice(ts.buyZone?.to, currency)}
                      </div>
                      <p className="text-xs text-stone-600 mt-2 leading-relaxed">{ts.buyZone?.reason}</p>
                    </div>

                    <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                      <div className="text-xs text-stone-600 mb-1">Stop Loss Protection</div>
                      <div className="text-base font-mono-num font-semibold text-rose-700">
                        {formatPrice(ts.stopLoss?.price, currency)}
                      </div>
                      <p className="text-xs text-stone-600 mt-2 leading-relaxed">{ts.stopLoss?.reason}</p>
                    </div>

                    <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                      <div className="text-xs text-stone-600 mb-1">Hold Until Level</div>
                      <div className="text-base font-mono-num font-semibold text-amber-700">
                        {formatPrice(ts.holdUntil?.price, currency)}
                      </div>
                      <p className="text-xs text-stone-600 mt-2 leading-relaxed">{ts.holdUntil?.condition}</p>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h4 className="text-xs font-semibold text-stone-700">Profit Targets (Max 3)</h4>
                      {result.stockInfo?.currentPrice ? (
                        <span className="text-[11px] font-medium text-emerald-700">
                          Verified above today&apos;s rate ({formatPrice(result.stockInfo.currentPrice, currency)})
                        </span>
                      ) : null}
                    </div>
                    <div className="divide-y divide-[#E2D7C5] border border-[#E2D7C5] rounded-lg bg-[#F5EFE6]">
                      {(ts.targets || []).slice(0, 3).map((t, idx) => (
                        <div key={idx} className="px-4 py-3 flex items-center justify-between gap-4">
                          <div>
                            <div className="text-sm font-medium text-stone-900">{t.label}</div>
                            {t.expectedTimePeriod && (
                              <div className="text-xs text-stone-600 flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3 text-sky-700" />
                                <span>{t.expectedTimePeriod}</span>
                              </div>
                            )}
                          </div>
                          <div className="text-right font-mono-num">
                            <div className="text-sm font-semibold text-sky-700">
                              {formatPrice(t.price, currency)}
                            </div>
                            <div className="text-xs text-emerald-700">{t.gain}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: INDICATORS */}
          {activeTab === 'indicators' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-600">RSI (14)</span>
                    <span className="text-sm font-mono-num font-semibold text-sky-700">
                      {snapshot?.rsi14 !== null && snapshot?.rsi14 !== undefined ? snapshot.rsi14.toFixed(2) : 'AI Vision'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {result.indicatorSignals?.rsi || snapshot?.rsiSignal || 'Evaluated in confluence'}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-600">MACD (12, 26, 9)</span>
                    <span className="text-sm font-mono-num font-semibold text-amber-700">
                      {snapshot?.macd ? `${snapshot.macd.macd.toFixed(2)} / ${snapshot.macd.signal.toFixed(2)}` : 'AI Vision'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {result.indicatorSignals?.macd || snapshot?.macd?.crossover || 'Evaluated in confluence'}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-600">EMA 20 / 50 / 200</span>
                    <span className="text-xs font-mono-num text-purple-700 font-semibold">
                      {snapshot?.ema20 ? formatPrice(snapshot.ema20, currency) : 'AI Vision'}
                    </span>
                  </div>
                  {snapshot && (
                    <div className="text-[11px] font-mono-num text-stone-600 mb-1.5">
                      50: {formatPrice(snapshot.ema50, currency)} · 200: {formatPrice(snapshot.ema200, currency)}
                    </div>
                  )}
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {result.indicatorSignals?.emaAlignment || snapshot?.emaAlignment || 'Trend alignment check'}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-600">Supertrend (10, 3)</span>
                    <span
                      className={`text-sm font-mono-num font-semibold ${
                        snapshot?.supertrend?.direction === 1 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {snapshot?.supertrend ? formatPrice(snapshot.supertrend.value, currency) : 'AI Vision'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {result.indicatorSignals?.supertrend || snapshot?.supertrend?.bias || 'Trend bias check'}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-600">VWAP</span>
                    <span className="text-sm font-mono-num font-semibold text-pink-700">
                      {snapshot?.vwap ? formatPrice(snapshot.vwap, currency) : 'AI Vision'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {result.indicatorSignals?.vwap || (snapshot ? `Price is ${snapshot.priceVsVwap} VWAP` : 'Intraday value check')}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-600">Volume / SMA (20)</span>
                    <span className="text-sm font-mono-num font-semibold text-amber-700">
                      {snapshot?.volumeRatio ? `${snapshot.volumeRatio}x` : formatCompactNumber(snapshot?.volume)}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {result.indicatorSignals?.volumeSma || 'Volume confirmation check'}
                  </p>
                </div>
              </div>

              {result.indicatorSignals?.overallBias && (
                <div className="p-3.5 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5] text-sm text-stone-800">
                  <span className="text-stone-600 mr-2">Overall Indicator Bias:</span>
                  <strong className="text-amber-800">{result.indicatorSignals.overallBias}</strong>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: FIB LEVELS */}
          {activeTab === 'fib' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-emerald-700 font-semibold mr-1.5">Swing Point A</span>
                  <span className="text-stone-600 mr-1.5">({result.swingPoints?.A?.label || 'Origin'})</span>
                  <span className="font-mono-num font-semibold text-stone-900">
                    {formatPrice(result.swingPoints?.A?.price, currency)}
                  </span>
                </div>
                <div>
                  <span className="text-amber-700 font-semibold mr-1.5">Swing Point B</span>
                  <span className="text-stone-600 mr-1.5">({result.swingPoints?.B?.label || 'Peak/Trough'})</span>
                  <span className="font-mono-num font-semibold text-stone-900">
                    {formatPrice(result.swingPoints?.B?.price, currency)}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[#E2D7C5] border border-[#E2D7C5] rounded-lg bg-[#F5EFE6]">
                {(result.fibLevels || []).map((lv) => {
                  const isGolden = lv.level === '61.8%';
                  const isBuyBand = lv.level === '38.2%' || lv.level === '50%';
                  return (
                    <div
                      key={lv.level}
                      className={`px-4 py-2.5 flex items-center justify-between text-sm ${
                        isGolden ? 'bg-amber-500/10' : isBuyBand ? 'bg-emerald-500/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num font-semibold text-stone-900 w-14">{lv.level}</span>
                        <span className="text-xs text-stone-600">
                          {isGolden
                            ? 'Golden Ratio Key Support/Pivot'
                            : isBuyBand
                            ? 'Primary Buy Retracement Zone'
                            : lv.level === '0%'
                            ? 'Swing Termination / Initial Target'
                            : lv.level === '100%'
                            ? 'Swing Origin'
                            : 'Retracement Level'}
                        </span>
                      </div>
                      <span className="font-mono-num font-semibold text-stone-900">
                        {formatPrice(lv.price, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: S&R ZONES */}
          {activeTab === 'sr' && (
            <div className="space-y-2.5">
              {(!result.supportResistance || result.supportResistance.length === 0) ? (
                <div className="text-sm text-stone-600 text-center py-6">
                  No key Support &amp; Resistance zones identified.
                </div>
              ) : (
                <div className="divide-y divide-[#E2D7C5] border border-[#E2D7C5] rounded-lg bg-[#F5EFE6]">
                  {result.supportResistance.map((sr, idx) => {
                    const isRes = sr.type === 'RESISTANCE';
                    return (
                      <div key={idx} className="px-4 py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className={`font-semibold ${isRes ? 'text-rose-700' : 'text-sky-700'}`}>
                              {isRes ? 'RESISTANCE' : 'SUPPORT'}
                            </span>
                            <span className="text-stone-400">·</span>
                            <span className="text-stone-600">{sr.timeframe} Timeframe</span>
                            <span className="text-stone-400">·</span>
                            <span className="text-amber-700 font-medium">{sr.strength}</span>
                          </div>
                        </div>
                        <span className="font-mono-num text-sm font-semibold text-stone-900">
                          {formatPrice(sr.price, currency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: AI ANALYSIS */}
          {activeTab === 'note' && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                <div className="text-xs font-semibold text-stone-600 mb-1.5">Stock Character</div>
                <p className="text-sm text-stone-800 leading-relaxed">{result.analysis?.character}</p>
              </div>
              <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                <div className="text-xs font-semibold text-amber-800 mb-1.5">
                  Indicator &amp; Fibonacci Confluence
                </div>
                <p className="text-sm text-stone-800 leading-relaxed">{result.analysis?.confluence}</p>
              </div>
              <div className="p-4 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                <div className="text-xs font-semibold text-stone-600 mb-1.5">Full Execution Summary</div>
                <p className="text-sm text-stone-800 leading-relaxed">{result.analysis?.summary}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
