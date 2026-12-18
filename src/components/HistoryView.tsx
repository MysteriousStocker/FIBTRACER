import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  GitCompare,
  Search,
  Trash2,
  LineChart,
  X,
} from 'lucide-react';
import {
  AnalysisResult,
  HistoryItem,
  formatPrice,
} from '../utils/indicators';
import { safeFetchJson } from '../utils/api';

interface HistoryViewProps {
  token: string;
  initialCompareMode?: boolean;
  onBack: () => void;
  onSelectHistoryItem: (item: HistoryItem, parsed: AnalysisResult) => void;
}

interface ParsedHistoryRow {
  raw: HistoryItem;
  parsed: AnalysisResult | null;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  token,
  initialCompareMode = false,
  onBack,
  onSelectHistoryItem,
}) => {
  const [items, setItems] = useState<ParsedHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isComparing, setIsComparing] = useState(initialCompareMode);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showCompareView, setShowCompareView] = useState(false);

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await safeFetchJson<{ history?: HistoryItem[] }>('/api/history', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const rows: ParsedHistoryRow[] = (data.history || []).map((item: HistoryItem) => {
        let parsed: AnalysisResult | null = null;
        try {
          const match = String(item.analysis || '').match(/\{[\s\S]*\}/);
          if (match) parsed = JSON.parse(match[0]);
        } catch {
          parsed = null;
        }
        return { raw: item, parsed };
      });
      setItems(rows);
    } catch (err: any) {
      setError(err.message || 'Network error loading history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [token]);

  useEffect(() => {
    setIsComparing(initialCompareMode);
    setSelectedIds([]);
    setShowCompareView(false);
  }, [initialCompareMode]);

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    try {
      await safeFetchJson(`/api/history/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setItems((prev) => prev.filter((row) => row.raw.id !== id));
      setSelectedIds((prev) => prev.filter((sid) => sid !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to delete history entry.');
    }
  };

  const toggleSelect = (row: ParsedHistoryRow) => {
    if (!isComparing) {
      if (row.parsed) {
        onSelectHistoryItem(row.raw, row.parsed);
      } else {
        setError('Stored analysis JSON for this entry could not be parsed.');
      }
      return;
    }

    setSelectedIds((prev) => {
      if (prev.includes(row.raw.id)) {
        return prev.filter((id) => id !== row.raw.id);
      }
      if (prev.length >= 2) {
        return [prev[1], row.raw.id];
      }
      return [...prev, row.raw.id];
    });
  };

  const filtered = items.filter((row) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    const sym = (row.raw.symbol || row.parsed?.stockInfo?.symbol || '').toLowerCase();
    const name = (row.raw.stock_name || row.parsed?.stockInfo?.name || '').toLowerCase();
    return sym.includes(q) || name.includes(q);
  });

  if (showCompareView && selectedIds.length === 2) {
    const first = items.find((i) => i.raw.id === selectedIds[0]);
    const second = items.find((i) => i.raw.id === selectedIds[1]);

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-display font-bold text-stone-900">Compare Stock Analyses</h2>
            <p className="text-sm text-stone-600">Side-by-side Fibonacci &amp; Exact Buy/Sell Comparison</p>
          </div>
          <button
            onClick={() => setShowCompareView(false)}
            className="px-4 py-2 rounded-lg border border-[#D6C7B2] bg-[#FBF8F3] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to History</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[first, second].map((entry, idx) => {
            if (!entry || !entry.parsed) return null;
            const r = entry.parsed;
            const cur = entry.raw.currency || r.stockInfo?.currency || 'INR';
            const buyP = entry.raw.exact_buy_price ?? r.tradeSetup?.exactBuyPrice?.price;
            const sellP = entry.raw.exact_sell_price ?? r.tradeSetup?.exactSellPrice?.price;
            const rec = entry.raw.recommendation || r.analysis?.recommendation || 'WAIT';

            return (
              <div key={idx} className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 border-b border-[#E2D7C5] pb-3">
                  <div>
                    <div className="text-base font-display font-bold text-stone-900">
                      {entry.raw.stock_name || r.stockInfo?.name || 'Chart Analysis'}
                    </div>
                    <div className="text-xs text-stone-600">
                      {(entry.raw.symbol || r.stockInfo?.symbol || '—')} · {entry.raw.timeframe || r.stockInfo?.timeframe || '1D'} ·{' '}
                      {new Date(entry.raw.timestamp).toLocaleString()}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      rec === 'BUY' ? 'text-emerald-700' : rec === 'SELL' || rec === 'AVOID' ? 'text-rose-700' : 'text-amber-700'
                    }`}
                  >
                    {rec} · {r.trend}
                  </span>
                </div>

                {entry.raw.image ? (
                  <img
                    src={entry.raw.image}
                    alt={entry.raw.stock_name || 'Analyzed Chart'}
                    referrerPolicy="no-referrer"
                    className="w-full h-52 object-cover rounded-lg border border-[#D6C7B2] bg-[#0B1120]"
                  />
                ) : (
                  <div className="w-full h-40 rounded-lg border border-[#D6C7B2] bg-[#0B1120] flex flex-col items-center justify-center text-slate-400 text-xs">
                    <LineChart className="w-6 h-6 mb-1.5" />
                    <span>No snapshot captured</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                    <div className="text-stone-600 mb-1">Exact Buy</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-700">
                      {formatPrice(buyP, cur)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                    <div className="text-stone-600 mb-1">Exact Sell</div>
                    <div className="font-mono-num text-sm font-bold text-sky-700">
                      {formatPrice(sellP, cur)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5]">
                    <div className="text-stone-600 mb-1">Stop Loss</div>
                    <div className="font-mono-num text-sm font-bold text-rose-700">
                      {formatPrice(r.tradeSetup?.stopLoss?.price, cur)}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F5EFE6] border border-[#E2D7C5] text-xs text-stone-700 leading-relaxed">
                  <div className="text-stone-900 font-semibold mb-1">Summary</div>
                  {r.analysis?.summary}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-stone-900">Analysis History</h2>
          <p className="text-sm text-stone-600">
            Database-persisted stock searches, Fibonacci setups, and exact Buy/Sell targets
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!isComparing ? (
            <button
              onClick={() => {
                setIsComparing(true);
                setSelectedIds([]);
              }}
              className="px-4 py-2 rounded-lg border border-amber-500/50 bg-amber-100/70 hover:bg-amber-200/70 text-amber-900 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>Compare Charts</span>
            </button>
          ) : (
            <>
              <button
                disabled={selectedIds.length !== 2}
                onClick={() => setShowCompareView(true)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span>View Comparison ({selectedIds.length}/2)</span>
              </button>
              <button
                onClick={() => {
                  setIsComparing(false);
                  setSelectedIds([]);
                }}
                className="px-3 py-2 rounded-lg border border-[#D6C7B2] bg-[#FBF8F3] hover:bg-[#EFE6D8] text-stone-700 text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </>
          )}

          <button
            onClick={onBack}
            className="px-4 py-2 rounded-lg border border-[#D6C7B2] bg-[#FBF8F3] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Analyzer</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter history by ticker or company name..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FBF8F3] border border-[#E2D7C5] text-sm text-stone-900 placeholder-stone-500 focus:outline-none focus:border-amber-600"
        />
      </div>

      {isComparing && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Select any 2 historical analyses below to compare them side-by-side ({selectedIds.length}/2 selected).
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-[#FBF8F3] border border-[#E2D7C5] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl p-10 text-center">
          <p className="text-sm text-stone-600 mb-3">
            {items.length === 0
              ? 'No saved stock analyses yet. Search for any global stock and run Gemini analysis to record your first setup.'
              : 'No history entries match your filter.'}
          </p>
          <button
            onClick={onBack}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
          >
            Analyze a Stock
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            const { raw, parsed } = row;
            const isSelected = selectedIds.includes(raw.id);
            const cur = raw.currency || parsed?.stockInfo?.currency || 'INR';
            const sym = raw.symbol || parsed?.stockInfo?.symbol || 'CHART';
            const name = raw.stock_name || parsed?.stockInfo?.name || 'Analyzed Chart';
            const tf = raw.timeframe || parsed?.stockInfo?.timeframe || '1D';
            const buyP = raw.exact_buy_price ?? parsed?.tradeSetup?.exactBuyPrice?.price;
            const sellP = raw.exact_sell_price ?? parsed?.tradeSetup?.exactSellPrice?.price;
            const refPrice = raw.current_price ?? parsed?.stockInfo?.currentPrice;
            const rec = raw.recommendation || parsed?.analysis?.recommendation || 'WAIT';
            const trend = raw.trend || parsed?.trend || '—';

            return (
              <div
                key={raw.id}
                onClick={() => toggleSelect(row)}
                className={`bg-[#FBF8F3] border rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-4 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/70'
                    : 'border-[#E2D7C5] hover:border-amber-600/60'
                }`}
              >
                {raw.image ? (
                  <img
                    src={raw.image}
                    alt={name}
                    referrerPolicy="no-referrer"
                    className="w-full md:w-44 h-24 object-cover rounded-lg border border-[#D6C7B2] bg-[#0B1120] shrink-0"
                  />
                ) : (
                  <div className="w-full md:w-44 h-24 rounded-lg border border-[#D6C7B2] bg-[#0B1120] flex flex-col items-center justify-center text-slate-400 text-xs shrink-0">
                    <LineChart className="w-5 h-5 mb-1" />
                    <span>{sym}</span>
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-display font-semibold text-stone-900 truncate">
                        {name} <span className="text-stone-500 font-mono-num text-sm">({sym})</span>
                      </h3>
                      <div className="text-xs text-stone-600 mt-0.5">
                        {tf} · {raw.mode === 'upload' ? 'Screenshot Vision' : 'Live Indicator Search'} ·{' '}
                        {new Date(raw.timestamp).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-semibold ${
                          rec === 'BUY'
                            ? 'text-emerald-700'
                            : rec === 'SELL' || rec === 'AVOID'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {rec} · {trend}
                      </span>
                      <button
                        onClick={(e) => handleDelete(e, raw.id)}
                        title="Delete entry"
                        className="p-1.5 rounded-md text-stone-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                    <div>
                      <span className="text-stone-500 block">Ref Price</span>
                      <span className="font-mono-num font-semibold text-stone-900">
                        {formatPrice(refPrice, cur)}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Exact Buy Price</span>
                      <span className="font-mono-num font-semibold text-emerald-700">
                        {formatPrice(buyP, cur)}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Exact Sell Price</span>
                      <span className="font-mono-num font-semibold text-sky-700">
                        {formatPrice(sellP, cur)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
