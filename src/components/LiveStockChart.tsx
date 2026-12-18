import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
  LineStyle,
  IChartApi,
  ISeriesApi,
  IPriceLine,
  UTCTimestamp,
} from 'lightweight-charts';
import { SwingLabelsPrimitive, SwingLabelAnchor } from './SwingLabelsPrimitive';
import {
  AnalysisResult,
  Candle,
  ChartIndicators,
  formatCompactNumber,
  formatPrice,
} from '../utils/indicators';

export interface IndicatorToggles {
  ema20: boolean;
  ema50: boolean;
  ema200: boolean;
  supertrend: boolean;
  vwap: boolean;
  volumeSma: boolean;
  rsi: boolean;
  macd: boolean;
  swingProV3: boolean;
}

export interface LiveStockChartHandle {
  takeSnapshot: () => string | null;
}

interface LiveStockChartProps {
  symbol: string;
  interval: string;
  currency: string;
  candles: Candle[];
  indicators: ChartIndicators;
  toggles: IndicatorToggles;
  analysisResult: AnalysisResult | null;
}

const FIB_COLORS: Record<string, string> = {
  '0%': '#94A3B8',
  '23.6%': '#38BDF8',
  '38.2%': '#10B981',
  '50%': '#F59E0B',
  '61.8%': '#FBBF24',
  '78.6%': '#F87171',
  '100%': '#94A3B8',
};

export const LiveStockChart = React.forwardRef<LiveStockChartHandle, LiveStockChartProps>(
  ({ symbol, interval, currency, candles, indicators, toggles, analysisResult }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
    const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
    const volSmaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const ema20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const ema50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const ema200SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const stBullSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const stBearSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const vwapSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
    const macdLineRef = useRef<ISeriesApi<'Line'> | null>(null);
    const macdSignalRef = useRef<ISeriesApi<'Line'> | null>(null);
    const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null);
    const swingLabelsRef = useRef<SwingLabelsPrimitive | null>(null);
    const priceLinesRef = useRef<IPriceLine[]>([]);
    const lastSymbolIntervalRef = useRef<string>('');

    const [hoverInfo, setHoverInfo] = useState<{
      time: string;
      open: number;
      high: number;
      low: number;
      close: number;
      volume: number;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      takeSnapshot: () => {
        if (!chartRef.current) return null;
        try {
          const canvas = chartRef.current.takeScreenshot();
          const maxW = 1400;
          if (canvas.width > maxW) {
            const scale = maxW / canvas.width;
            const out = document.createElement('canvas');
            out.width = maxW;
            out.height = Math.round(canvas.height * scale);
            const ctx = out.getContext('2d');
            if (ctx) {
              ctx.drawImage(canvas, 0, 0, out.width, out.height);
              return out.toDataURL('image/jpeg', 0.85);
            }
          }
          return canvas.toDataURL('image/jpeg', 0.85);
        } catch {
          return null;
        }
      },
    }));

    const chartHeight =
      420 + (toggles.rsi ? 115 : 0) + (toggles.macd ? 125 : 0);

    // Build / rebuild chart when symbol, interval, or pane toggles change
    useEffect(() => {
      if (!containerRef.current) return;

      const chart = createChart(containerRef.current, {
        width: containerRef.current.clientWidth,
        height: chartHeight,
        layout: {
          background: { color: '#0B1120' },
          textColor: '#94A3B8',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 11,
        },
        grid: {
          vertLines: { color: 'rgba(148, 163, 184, 0.06)' },
          horzLines: { color: 'rgba(148, 163, 184, 0.06)' },
        },
        crosshair: {
          vertLine: { color: 'rgba(245, 158, 11, 0.45)', labelBackgroundColor: '#1E293B' },
          horzLine: { color: 'rgba(245, 158, 11, 0.45)', labelBackgroundColor: '#1E293B' },
        },
        rightPriceScale: {
          borderColor: 'rgba(148, 163, 184, 0.16)',
          scaleMargins: {
            top: 0.08,
            bottom: toggles.volumeSma ? 0.22 : 0.1,
          },
        },
        timeScale: {
          borderColor: 'rgba(148, 163, 184, 0.16)',
          timeVisible: interval === '5m' || interval === '15m' || interval === '1h',
          secondsVisible: false,
        },
      });

      chartRef.current = chart;
      priceLinesRef.current = [];

      // Main Candle Series (Pane 0)
      const candleSeries = chart.addSeries(
        CandlestickSeries,
        {
          upColor: '#10B981',
          downColor: '#EF4444',
          borderUpColor: '#10B981',
          borderDownColor: '#EF4444',
          wickUpColor: '#10B981',
          wickDownColor: '#EF4444',
        },
        0
      );
      candleSeriesRef.current = candleSeries;
      const swingPrimitive = new SwingLabelsPrimitive();
      candleSeries.attachPrimitive(swingPrimitive);
      swingLabelsRef.current = swingPrimitive;

      // Volume + Volume SMA on Pane 0 overlay scale
      if (toggles.volumeSma) {
        const volSeries = chart.addSeries(
          HistogramSeries,
          {
            priceFormat: { type: 'volume' },
            priceScaleId: 'vol',
            lastValueVisible: false,
            priceLineVisible: false,
          },
          0
        );
        chart.priceScale('vol').applyOptions({
          scaleMargins: { top: 0.8, bottom: 0 },
        });
        volumeSeriesRef.current = volSeries;

        const volSmaSeries = chart.addSeries(
          LineSeries,
          {
            color: '#F59E0B',
            lineWidth: 1,
            priceScaleId: 'vol',
            lastValueVisible: false,
            priceLineVisible: false,
          },
          0
        );
        volSmaSeriesRef.current = volSmaSeries;
      } else {
        volumeSeriesRef.current = null;
        volSmaSeriesRef.current = null;
      }

      // EMAs
      ema20SeriesRef.current = toggles.ema20
        ? chart.addSeries(
            LineSeries,
            { color: '#38BDF8', lineWidth: 1, lastValueVisible: false, priceLineVisible: false, title: 'EMA 20' },
            0
          )
        : null;

      ema50SeriesRef.current = toggles.ema50
        ? chart.addSeries(
            LineSeries,
            { color: '#F59E0B', lineWidth: 1, lastValueVisible: false, priceLineVisible: false, title: 'EMA 50' },
            0
          )
        : null;

      ema200SeriesRef.current = toggles.ema200
        ? chart.addSeries(
            LineSeries,
            { color: '#A855F7', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, title: 'EMA 200' },
            0
          )
        : null;

      // VWAP
      vwapSeriesRef.current = toggles.vwap
        ? chart.addSeries(
            LineSeries,
            {
              color: '#EC4899',
              lineWidth: 1,
              lineStyle: LineStyle.Dashed,
              lastValueVisible: false,
              priceLineVisible: false,
              title: 'VWAP',
            },
            0
          )
        : null;

      // Supertrend (split bullish/bearish line series)
      if (toggles.supertrend) {
        stBullSeriesRef.current = chart.addSeries(
          LineSeries,
          { color: '#10B981', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, title: 'ST Bull' },
          0
        );
        stBearSeriesRef.current = chart.addSeries(
          LineSeries,
          { color: '#EF4444', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, title: 'ST Bear' },
          0
        );
      } else {
        stBullSeriesRef.current = null;
        stBearSeriesRef.current = null;
      }

      let nextPane = 1;

      // RSI Pane
      if (toggles.rsi) {
        const rsiPaneIdx = nextPane++;
        const rsiSeries = chart.addSeries(
          LineSeries,
          { color: '#38BDF8', lineWidth: 2, title: 'RSI(14)', priceLineVisible: false },
          rsiPaneIdx
        );
        rsiSeries.createPriceLine({
          price: 70,
          color: 'rgba(239, 68, 68, 0.5)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '70',
        });
        rsiSeries.createPriceLine({
          price: 30,
          color: 'rgba(16, 185, 129, 0.5)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '30',
        });
        rsiSeriesRef.current = rsiSeries;
      } else {
        rsiSeriesRef.current = null;
      }

      // MACD Pane
      if (toggles.macd) {
        const macdPaneIdx = nextPane++;
        macdHistRef.current = chart.addSeries(
          HistogramSeries,
          { lastValueVisible: false, priceLineVisible: false },
          macdPaneIdx
        );
        macdLineRef.current = chart.addSeries(
          LineSeries,
          { color: '#38BDF8', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, title: 'MACD' },
          macdPaneIdx
        );
        macdSignalRef.current = chart.addSeries(
          LineSeries,
          { color: '#F59E0B', lineWidth: 1, lastValueVisible: false, priceLineVisible: false, title: 'Signal' },
          macdPaneIdx
        );
      } else {
        macdHistRef.current = null;
        macdLineRef.current = null;
        macdSignalRef.current = null;
      }

      // Set pane heights
      const panes = chart.panes();
      let pIdx = 1;
      if (toggles.rsi && panes[pIdx]) {
        panes[pIdx].setHeight(110);
        pIdx++;
      }
      if (toggles.macd && panes[pIdx]) {
        panes[pIdx].setHeight(120);
      }

      // Crosshair readout
      chart.subscribeCrosshairMove((param) => {
        if (!param.time || !param.seriesData) {
          setHoverInfo(null);
          return;
        }
        const bar = param.seriesData.get(candleSeries) as
          | { open: number; high: number; low: number; close: number }
          | undefined;
        if (!bar) {
          setHoverInfo(null);
          return;
        }
        const volBar = volumeSeriesRef.current
          ? (param.seriesData.get(volumeSeriesRef.current) as { value: number } | undefined)
          : undefined;
        const ts = Number(param.time) * 1000;
        const d = new Date(ts);
        const timeStr =
          interval === '1d' || interval === '1wk'
            ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
            : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        setHoverInfo({
          time: timeStr,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: volBar?.value ?? 0,
        });
      });

      const handleResize = () => {
        if (containerRef.current && chartRef.current) {
          chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
        }
      };
      window.addEventListener('resize', handleResize);

      lastSymbolIntervalRef.current = '';

      return () => {
        window.removeEventListener('resize', handleResize);
        if (swingLabelsRef.current) {
          try {
            candleSeries.detachPrimitive(swingLabelsRef.current);
          } catch {
            // ignore on teardown
          }
          swingLabelsRef.current = null;
        }
        chart.remove();
        chartRef.current = null;
      };
    }, [symbol, interval, toggles.ema20, toggles.ema50, toggles.ema200, toggles.supertrend, toggles.vwap, toggles.volumeSma, toggles.rsi, toggles.macd, chartHeight]);

    // Populate / update data without breaking zoom on 5s ticker ticks
    useEffect(() => {
      if (!chartRef.current || !candleSeriesRef.current || candles.length === 0) return;

      const key = `${symbol}-${interval}`;
      const isInitialForKey = lastSymbolIntervalRef.current !== key;

      const candleData = candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));
      candleSeriesRef.current.setData(candleData);

      if (volumeSeriesRef.current) {
        volumeSeriesRef.current.setData(
          candles.map((c) => ({
            time: c.time as UTCTimestamp,
            value: c.volume,
            color: c.close >= c.open ? 'rgba(16, 185, 129, 0.32)' : 'rgba(239, 68, 68, 0.32)',
          }))
        );
      }

      if (volSmaSeriesRef.current) {
        volSmaSeriesRef.current.setData(
          indicators.volumeSma20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }

      if (ema20SeriesRef.current) {
        ema20SeriesRef.current.setData(
          indicators.ema20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (ema50SeriesRef.current) {
        ema50SeriesRef.current.setData(
          indicators.ema50.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (ema200SeriesRef.current) {
        ema200SeriesRef.current.setData(
          indicators.ema200.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (vwapSeriesRef.current) {
        vwapSeriesRef.current.setData(
          indicators.vwap.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (stBullSeriesRef.current && stBearSeriesRef.current) {
        stBullSeriesRef.current.setData(
          indicators.supertrend.map((p) =>
            p.direction === 1
              ? { time: p.time as UTCTimestamp, value: p.value }
              : { time: p.time as UTCTimestamp }
          )
        );
        stBearSeriesRef.current.setData(
          indicators.supertrend.map((p) =>
            p.direction === -1
              ? { time: p.time as UTCTimestamp, value: p.value }
              : { time: p.time as UTCTimestamp }
          )
        );
      }
      if (rsiSeriesRef.current) {
        rsiSeriesRef.current.setData(
          indicators.rsi14.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        );
      }
      if (macdHistRef.current && macdLineRef.current && macdSignalRef.current) {
        macdHistRef.current.setData(
          indicators.macd.map((p) => ({
            time: p.time as UTCTimestamp,
            value: p.histogram,
            color: p.histogram >= 0 ? 'rgba(16, 185, 129, 0.55)' : 'rgba(239, 68, 68, 0.55)',
          }))
        );
        macdLineRef.current.setData(
          indicators.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.macd }))
        );
        macdSignalRef.current.setData(
          indicators.macd.map((p) => ({ time: p.time as UTCTimestamp, value: p.signal }))
        );
      }

      if (swingLabelsRef.current) {
        if (toggles.swingProV3 && indicators.swingProV3?.signals?.length) {
          const candleByTime = new Map<number, Candle>();
          for (const c of candles) {
            candleByTime.set(c.time, c);
          }
          const sortedSignals = [...indicators.swingProV3.signals].sort((a, b) => a.time - b.time);
          const anchors: SwingLabelAnchor[] = [];
          for (const sig of sortedSignals) {
            const bar = candleByTime.get(sig.time);
            anchors.push({
              time: sig.time as UTCTimestamp,
              type: sig.type,
              high: bar ? bar.high : sig.price,
              low: bar ? bar.low : sig.price,
            });
          }
          swingLabelsRef.current.setSignals(anchors);
        } else {
          swingLabelsRef.current.setSignals([]);
        }
      }

      if (isInitialForKey) {
        chartRef.current.timeScale().fitContent();
        lastSymbolIntervalRef.current = key;
      }
    }, [symbol, interval, candles, indicators, toggles]);

    // Overlay Fibonacci Retracement, Exact Buy/Sell Prices, Stop Loss & S&R lines
    useEffect(() => {
      const series = candleSeriesRef.current;
      if (!series) return;

      priceLinesRef.current.forEach((line) => {
        try {
          series.removePriceLine(line);
        } catch {
          // ignore if series recreated
        }
      });
      priceLinesRef.current = [];

      if (!analysisResult || !analysisResult.tradable) return;

      const added: IPriceLine[] = [];

      // Fibonacci levels
      (analysisResult.fibLevels || []).forEach((lv) => {
        const color = FIB_COLORS[lv.level] || '#94A3B8';
        const isGolden = lv.level === '61.8%';
        const isBuyBand = lv.level === '38.2%' || lv.level === '50%';
        added.push(
          series.createPriceLine({
            price: lv.price,
            color,
            lineWidth: isGolden ? 2 : 1,
            lineStyle: isGolden || isBuyBand ? LineStyle.Solid : LineStyle.Dashed,
            axisLabelVisible: true,
            title: isGolden ? 'Fib 61.8% ★' : `Fib ${lv.level}`,
          })
        );
      });

      // Exact Buy Price
      if (analysisResult.tradeSetup?.exactBuyPrice?.price) {
        added.push(
          series.createPriceLine({
            price: analysisResult.tradeSetup.exactBuyPrice.price,
            color: '#10B981',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: 'EXACT BUY',
          })
        );
      }

      // Exact Sell Price
      if (analysisResult.tradeSetup?.exactSellPrice?.price) {
        added.push(
          series.createPriceLine({
            price: analysisResult.tradeSetup.exactSellPrice.price,
            color: '#3B82F6',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: 'EXACT SELL',
          })
        );
      }

      // Stop Loss
      if (analysisResult.tradeSetup?.stopLoss?.price) {
        added.push(
          series.createPriceLine({
            price: analysisResult.tradeSetup.stopLoss.price,
            color: '#EF4444',
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'STOP LOSS',
          })
        );
      }

      priceLinesRef.current = added;
    }, [analysisResult, candles.length]);

    const latest = candles[candles.length - 1];
    const displayBar = hoverInfo || (latest ? { ...latest, time: 'Latest Bar' } : null);

    return (
      <div className="bg-[#0B1120] border border-slate-800 rounded-xl overflow-hidden">
        {/* OHLCV Readout Strip */}
        <div className="px-4 py-2.5 border-b border-slate-800/80 bg-[#111827] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 font-mono-num">
            {displayBar ? (
              <>
                <span className="text-slate-400">{displayBar.time}</span>
                <span>
                  <span className="text-slate-500 mr-1">O</span>
                  <span className="text-slate-200">{formatPrice(displayBar.open, currency)}</span>
                </span>
                <span>
                  <span className="text-slate-500 mr-1">H</span>
                  <span className="text-emerald-400">{formatPrice(displayBar.high, currency)}</span>
                </span>
                <span>
                  <span className="text-slate-500 mr-1">L</span>
                  <span className="text-rose-400">{formatPrice(displayBar.low, currency)}</span>
                </span>
                <span>
                  <span className="text-slate-500 mr-1">C</span>
                  <span className="text-slate-100 font-semibold">{formatPrice(displayBar.close, currency)}</span>
                </span>
                <span>
                  <span className="text-slate-500 mr-1">Vol</span>
                  <span className="text-amber-400">{formatCompactNumber(displayBar.volume)}</span>
                </span>
              </>
            ) : (
              <span className="text-slate-500">Move cursor over chart to inspect candles</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            {toggles.ema20 && <span className="text-sky-400">EMA 20</span>}
            {toggles.ema50 && <span className="text-amber-400">EMA 50</span>}
            {toggles.ema200 && <span className="text-purple-400">EMA 200</span>}
            {toggles.supertrend && <span className="text-emerald-400">Supertrend</span>}
            {toggles.vwap && <span className="text-pink-400">VWAP</span>}
            {toggles.swingProV3 && <span className="text-lime-400">Swing Pro V3</span>}
          </div>
        </div>

        <div ref={containerRef} className="w-full" style={{ height: `${chartHeight}px` }} />
      </div>
    );
  }
);

LiveStockChart.displayName = 'LiveStockChart';
