import {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  SeriesType,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';

export interface SwingLabelAnchor {
  time: UTCTimestamp;
  type: 'BUY' | 'STRONG_BUY' | 'SELL';
  high: number;
  low: number;
}

interface RenderedLabelPoint {
  x: number;
  y: number;
  type: 'BUY' | 'STRONG_BUY' | 'SELL';
}

type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

class SwingLabelsPaneRenderer implements IPrimitivePaneRenderer {
  private _points: RenderedLabelPoint[] = [];

  setPoints(points: RenderedLabelPoint[]) {
    this._points = points;
  }

  draw(target: CanvasTarget): void {
    if (this._points.length === 0) return;

    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const pt of this._points) {
        if (pt.x < -80 || pt.x > mediaSize.width + 80) continue;

        const isSell = pt.type === 'SELL';
        const isStrongBuy = pt.type === 'STRONG_BUY';

        const label = isSell ? 'SELL' : isStrongBuy ? 'STRONG BUY' : 'BUY';
        const bgColor = isSell ? '#EF4444' : isStrongBuy ? '#84CC16' : '#16A34A';
        const borderColor = isStrongBuy ? 'rgba(15, 23, 42, 0.35)' : 'rgba(255, 255, 255, 0.25)';
        const textColor = isStrongBuy ? '#0F172A' : '#FFFFFF';

        const textWidth = ctx.measureText(label).width;
        const padX = 7;
        const boxW = Math.ceil(textWidth + padX * 2);
        const boxH = 20;
        const radius = 4;
        const pointerH = 6;
        const pointerHalfW = 5;
        const gap = 5;

        const idealBoxX = pt.x - boxW / 2;
        const boxX = Math.max(4, Math.min(mediaSize.width - boxW - 4, idealBoxX));
        const tipX = Math.max(
          boxX + radius + pointerHalfW,
          Math.min(boxX + boxW - radius - pointerHalfW, pt.x)
        );

        let boxY: number;
        let tipY: number;

        if (!isSell) {
          // Below bar, pointer pointing UP toward candle low
          boxY = Math.max(
            4 + pointerH,
            Math.min(mediaSize.height - boxH - 4, pt.y + gap + pointerH)
          );
          tipY = boxY - pointerH;
        } else {
          // Above bar, pointer pointing DOWN toward candle high
          boxY = Math.max(
            4,
            Math.min(mediaSize.height - boxH - pointerH - 4, pt.y - gap - pointerH - boxH)
          );
          tipY = boxY + boxH + pointerH;
        }

        ctx.beginPath();
        if (!isSell) {
          ctx.moveTo(boxX + radius, boxY);
          ctx.lineTo(tipX - pointerHalfW, boxY);
          ctx.lineTo(tipX, tipY);
          ctx.lineTo(tipX + pointerHalfW, boxY);
          ctx.lineTo(boxX + boxW - radius, boxY);
          ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + radius);
          ctx.lineTo(boxX + boxW, boxY + boxH - radius);
          ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - radius, boxY + boxH);
          ctx.lineTo(boxX + radius, boxY + boxH);
          ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - radius);
          ctx.lineTo(boxX, boxY + radius);
          ctx.quadraticCurveTo(boxX, boxY, boxX + radius, boxY);
        } else {
          ctx.moveTo(boxX + radius, boxY);
          ctx.lineTo(boxX + boxW - radius, boxY);
          ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + radius);
          ctx.lineTo(boxX + boxW, boxY + boxH - radius);
          ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - radius, boxY + boxH);
          ctx.lineTo(tipX + pointerHalfW, boxY + boxH);
          ctx.lineTo(tipX, tipY);
          ctx.lineTo(tipX - pointerHalfW, boxY + boxH);
          ctx.lineTo(boxX + radius, boxY + boxH);
          ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - radius);
          ctx.lineTo(boxX, boxY + radius);
          ctx.quadraticCurveTo(boxX, boxY, boxX + radius, boxY);
        }
        ctx.closePath();

        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = bgColor;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.lineWidth = 1;
        ctx.strokeStyle = borderColor;
        ctx.stroke();

        ctx.fillStyle = textColor;
        ctx.fillText(label, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
      }

      ctx.restore();
    });
  }
}

class SwingLabelsPaneView implements IPrimitivePaneView {
  private readonly _renderer = new SwingLabelsPaneRenderer();

  update(points: RenderedLabelPoint[]) {
    this._renderer.setPoints(points);
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'top';
  }

  renderer(): IPrimitivePaneRenderer | null {
    return this._renderer;
  }
}

export class SwingLabelsPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null;
  private _series: ISeriesApi<SeriesType, Time> | null = null;
  private _requestUpdate: (() => void) | null = null;
  private _items: SwingLabelAnchor[] = [];
  private readonly _paneView = new SwingLabelsPaneView();
  private readonly _paneViews: readonly IPrimitivePaneView[] = [this._paneView];

  attached(param: SeriesAttachedParameter<Time, SeriesType>): void {
    this._chart = param.chart;
    this._series = param.series;
    this._requestUpdate = param.requestUpdate;
    this.updateAllViews();
  }

  detached(): void {
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
  }

  setSignals(items: SwingLabelAnchor[]): void {
    this._items = items;
    this.updateAllViews();
    this._requestUpdate?.();
  }

  updateAllViews(): void {
    if (!this._chart || !this._series) {
      this._paneView.update([]);
      return;
    }

    const timeScale = this._chart.timeScale();
    const points: RenderedLabelPoint[] = [];

    for (const item of this._items) {
      const x = timeScale.timeToCoordinate(item.time);
      if (x === null) continue;
      const targetPrice = item.type === 'SELL' ? item.high : item.low;
      const y = this._series.priceToCoordinate(targetPrice);
      if (y === null) continue;
      points.push({ x, y, type: item.type });
    }

    this._paneView.update(points);
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews;
  }
}
