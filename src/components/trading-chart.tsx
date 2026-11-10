'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { timeframeLabel as chartTimeframeLabel } from '@/lib/trading-timeframes';

export type ChartTradeSetup = {
  time: number;
  side: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3?: number;
};

export type ChartPayload = {
  symbol: string;
  timeframe: number;
  strategyId: string;
  bars: Array<{ time: number; open: number; high: number; low: number; close: number }>;
  overlays: Array<{ id: string; title: string; color: string; lineStyle?: number; points: Array<{ time: number; value: number }> }>;
  rsi: Array<{ time: number; value: number }>;
  markers: Array<{ time: number; position: 'aboveBar' | 'belowBar'; shape: 'arrowUp' | 'arrowDown' | 'circle'; text: string; color: string }>;
  tradeSetups?: ChartTradeSetup[];
  signalNote?: string;
  showRsi?: boolean;
  pnl: { totalTrades: number; wins: number; losses: number; winRate: number; netPoints: number };
  account?: { balance?: number; equity?: number; profit?: number; currency?: string };
};

export type LiveTick = {
  bid: number;
  ask: number;
  mid: number;
  source?: string;
  time?: number;
};

type Ohlc = { open: number; high: number; low: number; close: number; time?: number };

type PlacedSignalLabel = {
  key: string;
  side: 'BUY' | 'SELL';
  left: number;
  top: number;
  entry: string;
  sl: string;
  tp1: string;
  tp2: string;
  tp3?: string;
};

function uniqueBars<T extends { time: number }>(bars: T[]): T[] {
  const sorted = [...bars].sort((a, b) => a.time - b.time);
  const out: T[] = [];
  for (const bar of sorted) {
    const prev = out[out.length - 1];
    if (prev && prev.time === bar.time) out[out.length - 1] = bar;
    else out.push(bar);
  }
  return out;
}

function toTime(value: number): UTCTimestamp {
  return value as UTCTimestamp;
}

function formatChartIst(unixSec: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(unixSec * 1000));
}

/** MT5 timeframe enum → bar period in seconds */
export function mt5TimeframeSeconds(timeframe: number): number {
  const map: Record<number, number> = {
    16385: 3600,
    16386: 7200,
    16387: 10800,
    16388: 14400,
    16390: 86400,
    16408: 604800,
  };
  if (map[timeframe]) return map[timeframe];
  if (timeframe >= 1 && timeframe <= 1440) return timeframe * 60;
  return 300;
}

function priceFormatForSymbol(symbol: string) {
  const upper = symbol.toUpperCase();
  if (upper.includes('XAU') || upper.includes('GOLD')) {
    return { type: 'price' as const, precision: 2, minMove: 0.01 };
  }
  if (upper.includes('JPY')) {
    return { type: 'price' as const, precision: 3, minMove: 0.001 };
  }
  return { type: 'price' as const, precision: 5, minMove: 0.00001 };
}

function timeframeLabel(timeframe: number) {
  return chartTimeframeLabel(timeframe);
}

function formatPrice(value: number, symbol: string) {
  const fmt = priceFormatForSymbol(symbol);
  return value.toFixed(fmt.precision);
}

const CHART_HEIGHTS = {
  default: { price: 480, rsi: 128 },
  pro: { price: 560, rsi: 140 },
} as const;

function currentBarOpenTime(unixSec: number, periodSec: number) {
  return Math.floor(unixSec / periodSec) * periodSec;
}

function updateLinePoint(
  series: ISeriesApi<'Line'> | null,
  time: UTCTimestamp,
  value: number,
) {
  if (!series) return;
  try {
    series.update({ time, value });
  } catch {
    series.setData([{ time, value }]);
  }
}

export type TradingChartHandle = {
  applyTick: (tick: LiveTick) => void;
};

export const TradingChart = forwardRef<
  TradingChartHandle,
  {
    data: ChartPayload | null;
    live?: boolean;
    updatedAt?: number | null;
    refreshing?: boolean;
    liveTick?: LiveTick | null;
    tickStreamConnected?: boolean;
    size?: 'default' | 'pro';
    fillParent?: boolean;
    onChartViewLockChange?: (viewingHistory: boolean) => void;
  }
>(function TradingChart(
  {
    data,
    live = false,
    updatedAt,
    refreshing = false,
    liveTick = null,
    tickStreamConnected = false,
    size = 'default',
    fillParent = false,
    onChartViewLockChange,
  },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const priceHost = useRef<HTMLDivElement>(null);
  const rsiHost = useRef<HTMLDivElement>(null);
  const priceChartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const candlesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const rsiLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiLowerRef = useRef<ISeriesApi<'Line'> | null>(null);
  const overlayRefs = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const tickMidLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const tickBidLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const tickAskLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const lastBarRef = useRef<{ time: number; open: number; high: number; low: number; close: number } | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const followRealtimeRef = useRef(false);
  const programmaticScrollRef = useRef(false);
  const isSyncingChartsRef = useRef(false);
  const userPannedRef = useRef(false);
  const visibleTimeRangeRef = useRef<{ from: UTCTimestamp; to: UTCTimestamp } | null>(null);
  const onChartViewLockChangeRef = useRef(onChartViewLockChange);
  onChartViewLockChangeRef.current = onChartViewLockChange;

  const notifyViewLock = useCallback((viewingHistory: boolean) => {
    onChartViewLockChangeRef.current?.(viewingHistory);
  }, []);
  const barCountRef = useRef(0);
  const structuralKey = data ? `${data.strategyId}|${data.symbol}|${data.timeframe}` : '';
  const dataRevision = data
    ? `${data.bars.length}:${data.bars.at(-1)?.time ?? 0}:${data.bars.at(-1)?.close ?? 0}`
    : '';

  const chartHeights = size === 'pro' ? CHART_HEIGHTS.pro : CHART_HEIGHTS.default;

  const [hoverOhlc, setHoverOhlc] = useState<Ohlc | null>(null);
  const [displayPrice, setDisplayPrice] = useState<number | null>(null);
  const [changePts, setChangePts] = useState<number | null>(null);
  const [candleCountdown, setCandleCountdown] = useState('');
  const [signalLabels, setSignalLabels] = useState<PlacedSignalLabel[]>([]);
  const [hoveredSignalKey, setHoveredSignalKey] = useState<string | null>(null);
  const signalHoverLockRef = useRef<string | null>(null);
  const pricePaneRef = useRef<HTMLDivElement>(null);

  const applyTick = useCallback((incoming: LiveTick) => {
    const chartData = dataRef.current;
    if (!chartData || !candlesRef.current) return;

    const period = mt5TimeframeSeconds(chartData.timeframe);
    const nowSec = Math.floor(Date.now() / 1000);
    const rawSec = incoming.time ? Math.floor(incoming.time) : nowSec;
    const tickSec = rawSec > 0 ? rawSec : nowSec;
    const barTime = currentBarOpenTime(tickSec, period);
    const mid = incoming.mid;
    const base = lastBarRef.current;

    if (!base) return;

    if (barTime > base.time) {
      const next = {
        time: barTime,
        open: mid,
        high: Math.max(incoming.ask, mid),
        low: Math.min(incoming.bid, mid),
        close: mid,
      };
      lastBarRef.current = next;
      candlesRef.current.update({
        time: toTime(next.time),
        open: next.open,
        high: next.high,
        low: next.low,
        close: next.close,
      });
    } else {
      const next = {
        time: base.time,
        open: base.open,
        high: Math.max(base.high, incoming.ask, mid),
        low: Math.min(base.low, incoming.bid, mid),
        close: mid,
      };
      lastBarRef.current = next;
      candlesRef.current.update({
        time: toTime(next.time),
        open: next.open,
        high: next.high,
        low: next.low,
        close: next.close,
      });
    }

    const lineTime = toTime(lastBarRef.current.time);
    updateLinePoint(tickMidLineRef.current, lineTime, mid);
    updateLinePoint(tickBidLineRef.current, lineTime, incoming.bid);
    updateLinePoint(tickAskLineRef.current, lineTime, incoming.ask);

    setDisplayPrice(mid);
  }, []);

  const layoutSignalLabels = useCallback(() => {
    const chart = priceChartRef.current;
    const series = candlesRef.current;
    const pane = pricePaneRef.current;
    const chartData = dataRef.current;
    if (!chart || !series || !pane || !chartData) {
      setSignalLabels([]);
      return;
    }

    const setups = chartData.tradeSetups ?? [];
    const paneWidth = pane.clientWidth;
    const paneHeight = pane.clientHeight;
    const placed: PlacedSignalLabel[] = [];

    for (const setup of setups) {
      const x = chart.timeScale().timeToCoordinate(toTime(setup.time));
      const y = series.priceToCoordinate(setup.entry);
      if (x === null || y === null) continue;
      if (x < -40 || x > paneWidth + 40 || y < -60 || y > paneHeight + 60) continue;

      placed.push({
        key: `${setup.side}-${setup.time}`,
        side: setup.side,
        left: x,
        top: setup.side === 'BUY' ? y + 14 : y - 14,
        entry: formatPrice(setup.entry, chartData.symbol),
        sl: formatPrice(setup.stopLoss, chartData.symbol),
        tp1: formatPrice(setup.takeProfit1, chartData.symbol),
        tp2: formatPrice(setup.takeProfit2, chartData.symbol),
        tp3: setup.takeProfit3 != null ? formatPrice(setup.takeProfit3, chartData.symbol) : undefined,
      });
    }

    setSignalLabels(placed);
  }, []);

  const syncOverlaySeries = useCallback((
    chart: IChartApi,
    overlays: ChartPayload['overlays'],
    priceFmt: ReturnType<typeof priceFormatForSymbol>,
  ) => {
    const live = new Set(overlays.map((overlay) => overlay.id));
    for (const [id, series] of overlayRefs.current) {
      if (!live.has(id)) {
        chart.removeSeries(series);
        overlayRefs.current.delete(id);
      }
    }
    for (const overlay of overlays) {
      let series = overlayRefs.current.get(overlay.id);
      if (!series) {
        const isTradeLevel = overlay.id.startsWith('trade-');
        series = chart.addSeries(LineSeries, {
          color: overlay.color,
          lineWidth: 2,
          lineStyle: overlay.lineStyle ?? 0,
          title: overlay.title,
          priceLineVisible: false,
          lastValueVisible: isTradeLevel ? false : overlay.title.length > 0,
          crosshairMarkerVisible: false,
          priceFormat: priceFmt,
        });
        overlayRefs.current.set(overlay.id, series);
      }
      const isTradeLevel = overlay.id.startsWith('trade-');
      series.applyOptions({
        title: overlay.title,
        color: overlay.color,
        lineStyle: overlay.lineStyle ?? 0,
        lastValueVisible: isTradeLevel ? false : overlay.title.length > 0,
      });
      series.setData(overlay.points.map((point) => ({ time: toTime(point.time), value: point.value })));
    }
  }, []);

  const lockSignalHover = useCallback((key: string) => {
    signalHoverLockRef.current = key;
    setHoveredSignalKey(key);
  }, []);

  const releaseSignalHover = useCallback(() => {
    signalHoverLockRef.current = null;
    setHoveredSignalKey(null);
  }, []);

  useImperativeHandle(ref, () => ({ applyTick }), [applyTick]);

  useEffect(() => {
    if (!data?.timeframe) return;
    const period = mt5TimeframeSeconds(data.timeframe);
    const updateCountdown = () => {
      const now = Math.floor(Date.now() / 1000);
      const barOpen = currentBarOpenTime(now, period);
      const nextClose = barOpen + period;
      const left = Math.max(0, nextClose - now);
      const m = Math.floor(left / 60);
      const s = left % 60;
      setCandleCountdown(`${m}:${String(s).padStart(2, '0')}`);
    };
    updateCountdown();
    const id = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(id);
  }, [data?.timeframe, structuralKey]);

  const scrollToRealtime = useCallback(() => {
    const chart = priceChartRef.current;
    if (!chart) return;
    followRealtimeRef.current = true;
    userPannedRef.current = false;
    notifyViewLock(false);
    programmaticScrollRef.current = true;
    chart.timeScale().scrollToRealTime();
    rsiChartRef.current?.timeScale().scrollToRealTime();
  }, [notifyViewLock]);

  const resizeCharts = useCallback(
    (opts?: { refit?: boolean }) => {
      const priceChart = priceChartRef.current;
      const rsiChart = rsiChartRef.current;
      const priceEl = priceHost.current;
      const rsiEl = rsiHost.current;
      if (!priceChart || !priceEl) return;

      const width = Math.max(1, priceEl.clientWidth);
      const priceHeight = fillParent
        ? Math.max(220, priceEl.clientHeight)
        : chartHeights.price;

      priceChart.applyOptions({ width, height: priceHeight });
      if (rsiChart && rsiEl) {
        const rsiHeight = fillParent
          ? Math.max(88, rsiEl.clientHeight)
          : chartHeights.rsi;
        rsiChart.applyOptions({ width, height: rsiHeight });
      }
      layoutSignalLabels();

      if (opts?.refit) {
        programmaticScrollRef.current = true;
        priceChart.timeScale().fitContent();
        rsiChart?.timeScale().fitContent();
      }
    },
    [fillParent, chartHeights.price, chartHeights.rsi, layoutSignalLabels],
  );

  const fitChart = useCallback(() => {
    resizeCharts({ refit: true });
    followRealtimeRef.current = false;
    userPannedRef.current = true;
    notifyViewLock(true);
  }, [resizeCharts, notifyViewLock]);

  const restoreVisibleRange = useCallback((priceChart: IChartApi, rsiChart: IChartApi | null) => {
    if (followRealtimeRef.current) {
      programmaticScrollRef.current = true;
      priceChart.timeScale().scrollToRealTime();
      rsiChart?.timeScale().scrollToRealTime();
      return;
    }
    const saved = visibleTimeRangeRef.current;
    if (saved && userPannedRef.current) {
      programmaticScrollRef.current = true;
      try {
        priceChart.timeScale().setVisibleRange(saved);
        rsiChart?.timeScale().setVisibleRange(saved);
      } catch {
        /* range may be invalid after large data change */
      }
      return;
    }
    if (!userPannedRef.current) {
      programmaticScrollRef.current = true;
      priceChart.timeScale().fitContent();
      rsiChart?.timeScale().fitContent();
    }
  }, []);

  const captureVisibleRange = useCallback((priceChart: IChartApi) => {
    const range = priceChart.timeScale().getVisibleRange();
    if (range?.from != null && range.to != null) {
      visibleTimeRangeRef.current = {
        from: range.from as UTCTimestamp,
        to: range.to as UTCTimestamp,
      };
    }
  }, []);

  const showRsiPanel = data?.showRsi === true;

  useEffect(() => {
    if (!data || !priceHost.current) return;
    const rsiEnabled = data.showRsi === true;

    priceChartRef.current?.remove();
    rsiChartRef.current?.remove();
    candlesRef.current = null;
    rsiLineRef.current = null;
    rsiUpperRef.current = null;
    rsiLowerRef.current = null;
    overlayRefs.current.clear();
    markersRef.current = null;
    tickMidLineRef.current = null;
    tickBidLineRef.current = null;
    tickAskLineRef.current = null;

    const priceFmt = priceFormatForSymbol(data.symbol);

    const baseOptions = {
      layout: {
        background: { type: ColorType.Solid, color: '#0d1110' },
        textColor: '#9aa89f',
        fontSize: 12,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      },
      grid: {
        vertLines: { color: '#1a221e', style: 1 },
        horzLines: { color: '#1a221e', style: 1 },
      },
      rightPriceScale: {
        visible: true,
        borderVisible: true,
        borderColor: '#2a342e',
        scaleMargins: { top: 0.06, bottom: 0.08 },
      },
      localization: {
        timeFormatter: (time: number) => formatChartIst(time),
      },
      timeScale: {
        borderColor: '#2a342e',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 10,
        minBarSpacing: 4,
        fixLeftEdge: false,
        fixRightEdge: false,
        shiftVisibleRangeOnNewBar: false,
        lockVisibleTimeRangeOnResize: fillParent,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#4a6356', width: 1, style: 2, labelBackgroundColor: '#243028' },
        horzLine: { color: '#4a6356', width: 1, style: 2, labelBackgroundColor: '#243028' },
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: true },
        mouseWheel: true,
        pinch: true,
      },
    } as const;

    const hostWidth = Math.max(1, priceHost.current.clientWidth || wrapRef.current?.clientWidth || 640);
    const initialPriceHeight = fillParent
      ? Math.max(220, priceHost.current.clientHeight || chartHeights.price)
      : chartHeights.price;
    const priceChart = createChart(priceHost.current, {
      ...baseOptions,
      width: hostWidth,
      height: initialPriceHeight,
    });

    let rsiChart: IChartApi | null = null;
    if (rsiEnabled && rsiHost.current) {
      const initialRsiHeight = fillParent
        ? Math.max(88, rsiHost.current.clientHeight || chartHeights.rsi)
        : chartHeights.rsi;
      rsiChart = createChart(rsiHost.current, {
        ...baseOptions,
        width: Math.max(1, rsiHost.current.clientWidth || hostWidth),
        height: initialRsiHeight,
      });
    }

    priceChartRef.current = priceChart;
    rsiChartRef.current = rsiChart;

    const candles = priceChart.addSeries(CandlestickSeries, {
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderUpColor: '#26a69a',
      borderDownColor: '#ef5350',
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
      priceFormat: priceFmt,
      lastValueVisible: true,
      priceLineVisible: true,
    });
    candlesRef.current = candles;

    const tickLineBase = {
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      priceFormat: priceFmt,
    } as const;
    tickBidLineRef.current = priceChart.addSeries(LineSeries, {
      ...tickLineBase,
      color: '#ef5350aa',
      lineStyle: 2,
      title: 'Bid',
    });
    tickAskLineRef.current = priceChart.addSeries(LineSeries, {
      ...tickLineBase,
      color: '#26a69aaa',
      lineStyle: 2,
      title: 'Ask',
    });
    tickMidLineRef.current = priceChart.addSeries(LineSeries, {
      color: '#ffd54f',
      lineWidth: 2,
      title: 'Live',
      priceLineVisible: true,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      priceFormat: priceFmt,
    });

    for (const overlay of data.overlays) {
      const isTradeLevel = overlay.id.startsWith('trade-');
      const line = priceChart.addSeries(LineSeries, {
        color: overlay.color,
        lineWidth: 2,
        lineStyle: overlay.lineStyle ?? 0,
        title: overlay.title,
        priceLineVisible: false,
        lastValueVisible: isTradeLevel ? false : overlay.title.length > 0,
        crosshairMarkerVisible: false,
        priceFormat: priceFmt,
      });
      overlayRefs.current.set(overlay.id, line);
    }

    if (rsiChart) {
      const rsiLine = rsiChart.addSeries(LineSeries, {
        color: '#7eb8ff',
        lineWidth: 2,
        title: 'RSI',
        priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
      });
      rsiLineRef.current = rsiLine;
      rsiUpperRef.current = rsiChart.addSeries(LineSeries, {
        color: '#5c5340',
        lineWidth: 1,
        lineStyle: 2,
        title: '70',
        priceLineVisible: false,
        lastValueVisible: false,
      });
      rsiLowerRef.current = rsiChart.addSeries(LineSeries, {
        color: '#5c5340',
        lineWidth: 1,
        lineStyle: 2,
        title: '30',
        priceLineVisible: false,
        lastValueVisible: false,
      });
    }

    barCountRef.current = data.bars.length;

    const onUserVisibleRangeChange = (range: { from: Time; to: Time } | null) => {
      if (programmaticScrollRef.current) {
        programmaticScrollRef.current = false;
        return;
      }
      if (isSyncingChartsRef.current) return;
      if (!range?.from || !range.to) return;
      visibleTimeRangeRef.current = {
        from: range.from as UTCTimestamp,
        to: range.to as UTCTimestamp,
      };
      const lastBarTime = data.bars.at(-1)?.time;
      if (lastBarTime && (range.to as number) < lastBarTime) {
        userPannedRef.current = true;
        followRealtimeRef.current = false;
        notifyViewLock(true);
      }
    };

    priceChart.timeScale().subscribeVisibleTimeRangeChange(onUserVisibleRangeChange);

    const onPanStart = () => {
      userPannedRef.current = true;
      followRealtimeRef.current = false;
      notifyViewLock(true);
    };
    const chartElements = [priceChart.chartElement()];
    if (rsiChart) chartElements.push(rsiChart.chartElement());
    for (const el of chartElements) {
      el.addEventListener('pointerdown', onPanStart, { passive: true });
      el.addEventListener('wheel', onPanStart, { passive: true });
    }

    priceChart.subscribeCrosshairMove((param) => {
      if (!param.time || !candlesRef.current) {
        setHoverOhlc(null);
        return;
      }
      const barTime = param.time as number;
      const candle = param.seriesData.get(candlesRef.current) as Ohlc | undefined;
      if (candle && 'open' in candle) {
        setHoverOhlc({
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          time: barTime,
        });
      } else {
        setHoverOhlc(null);
      }
    });

    const syncCharts = (source: IChartApi, target: IChartApi) => {
      source.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (!range || isSyncingChartsRef.current || programmaticScrollRef.current) return;
        isSyncingChartsRef.current = true;
        target.timeScale().setVisibleLogicalRange(range);
        isSyncingChartsRef.current = false;
      });
    };
    if (rsiChart) {
      syncCharts(priceChart, rsiChart);
      syncCharts(rsiChart, priceChart);
    }

    followRealtimeRef.current = false;
    userPannedRef.current = false;
    visibleTimeRangeRef.current = null;

    requestAnimationFrame(() => {
      resizeCharts({ refit: !userPannedRef.current });
    });

    return () => {
      priceChart.timeScale().unsubscribeVisibleTimeRangeChange(onUserVisibleRangeChange);
      for (const el of chartElements) {
        el.removeEventListener('pointerdown', onPanStart);
        el.removeEventListener('wheel', onPanStart);
      }
      priceChart.remove();
      rsiChart?.remove();
      priceChartRef.current = null;
      rsiChartRef.current = null;
      candlesRef.current = null;
      overlayRefs.current.clear();
      markersRef.current = null;
    };
  }, [structuralKey, notifyViewLock, fillParent, chartHeights.price, chartHeights.rsi, resizeCharts, data?.showRsi]);

  useEffect(() => {
    if (!data || !candlesRef.current || !priceChartRef.current) return;

    const priceChart = priceChartRef.current;
    const rsiChart = rsiChartRef.current;

    captureVisibleRange(priceChart);

    const bars = uniqueBars(data.bars).map((bar) => ({
      time: toTime(bar.time),
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
    }));
    candlesRef.current.setData(bars);
    lastBarRef.current = data.bars.at(-1) ?? null;
    barCountRef.current = data.bars.length;
    tickMidLineRef.current?.setData([]);
    tickBidLineRef.current?.setData([]);
    tickAskLineRef.current?.setData([]);

    const prev = data.bars.at(-2);
    const last = data.bars.at(-1);
    if (last) {
      setDisplayPrice(last.close);
      setChangePts(prev ? last.close - prev.close : 0);
    }

    syncOverlaySeries(priceChart, data.overlays, priceFormatForSymbol(data.symbol));

    if (data.showRsi === true && rsiChart) {
      const rsiPoints = data.rsi.map((point) => ({ time: toTime(point.time), value: point.value }));
      rsiLineRef.current?.setData(rsiPoints);
      const band = rsiPoints.map((point) => ({ time: point.time, value: 70 }));
      const bandLow = rsiPoints.map((point) => ({ time: point.time, value: 30 }));
      rsiUpperRef.current?.setData(band);
      rsiLowerRef.current?.setData(bandLow);
    }

    resizeCharts();
    restoreVisibleRange(priceChart, rsiChart);
    requestAnimationFrame(() => layoutSignalLabels());
  }, [dataRevision, structuralKey, captureVisibleRange, restoreVisibleRange, layoutSignalLabels, syncOverlaySeries, resizeCharts]);

  useEffect(() => {
    if (!data || !candlesRef.current) return;
    const markers = [...data.markers]
      .sort((a, b) => a.time - b.time || a.text.localeCompare(b.text))
      .map((marker) => ({
        time: toTime(marker.time),
        position: marker.position,
        shape: marker.shape,
        color: marker.color,
        text: marker.text,
      })) as SeriesMarker<Time>[];
    if (markersRef.current) {
      markersRef.current.setMarkers(markers);
    } else {
      markersRef.current = createSeriesMarkers(candlesRef.current, markers);
    }
    if (priceChartRef.current) {
      syncOverlaySeries(priceChartRef.current, data.overlays, priceFormatForSymbol(data.symbol));
    }
  }, [data, structuralKey]);

  useEffect(() => {
    layoutSignalLabels();
    const chart = priceChartRef.current;
    if (!chart) return;
    const onRange = () => layoutSignalLabels();
    chart.timeScale().subscribeVisibleTimeRangeChange(onRange);
    return () => chart.timeScale().unsubscribeVisibleTimeRangeChange(onRange);
  }, [layoutSignalLabels, structuralKey, dataRevision, data?.tradeSetups?.length]);

  useEffect(() => {
    if (liveTick) applyTick(liveTick);
  }, [liveTick, applyTick]);

  useEffect(() => {
    if (!live && !liveTick && !tickStreamConnected) {
      priceChartRef.current?.applyOptions({ timeScale: { secondsVisible: false } });
    }
  }, [live, liveTick, tickStreamConnected]);

  useEffect(() => {
    const priceEl = priceHost.current;
    const rsiEl = rsiHost.current;
    if (!priceEl) return;
    const onResize = () => resizeCharts();
    const ro = new ResizeObserver(onResize);
    ro.observe(priceEl);
    if (rsiEl) ro.observe(rsiEl);
    const wrap = wrapRef.current;
    if (wrap) ro.observe(wrap);
    onResize();
    return () => ro.disconnect();
  }, [structuralKey, resizeCharts]);

  if (!data) {
    return (
      <div className="tv-chart-empty">
        <strong>Chart workspace</strong>
        <p>Connect MT5, open Strategies — candles, indicators, and live ticks load here.</p>
      </div>
    );
  }

  const legend = hoverOhlc ?? (lastBarRef.current
    ? {
        open: lastBarRef.current.open,
        high: lastBarRef.current.high,
        low: lastBarRef.current.low,
        close: displayPrice ?? lastBarRef.current.close,
      }
    : null);
  const delta = legend && lastBarRef.current ? legend.close - legend.open : changePts;
  const deltaClass = delta !== null && delta !== undefined ? (delta >= 0 ? 'pos' : 'neg') : '';

  return (
    <div className={`tv-chart-stack ${size === 'pro' ? 'tv-chart-pro' : ''}${fillParent ? ' tv-chart-fill' : ''}`} ref={wrapRef}>
      <div className="tv-chart-toolbar tv-chart-toolbar-main">
        <div className="tv-symbol-block">
          <strong className="tv-symbol-name">{data.symbol}</strong>
          <span className="tv-symbol-meta">
            {timeframeLabel(data.timeframe)} · IST · closes in <strong>{candleCountdown || '—'}</strong> · {data.strategyId.replaceAll('_', ' ')}
          </span>
        </div>
        {legend && (
          <div className="tv-ohlc-legend">
            <span>O <b>{formatPrice(legend.open, data.symbol)}</b></span>
            <span>H <b>{formatPrice(legend.high, data.symbol)}</b></span>
            <span>L <b>{formatPrice(legend.low, data.symbol)}</b></span>
            <span>C <b>{formatPrice(legend.close, data.symbol)}</b></span>
            {delta !== null && delta !== undefined && (
              <span className={`tv-ohlc-delta ${deltaClass}`}>
                {delta >= 0 ? '+' : ''}{formatPrice(delta, data.symbol)}
              </span>
            )}
          </div>
        )}
        <div className="tv-chart-toolbar-actions">
          <button type="button" className="tv-chart-btn" onClick={fitChart} title="Fit all bars">
            Fit
          </button>
          <button type="button" className="tv-chart-btn" onClick={scrollToRealtime} title="Scroll to latest bar">
            Latest
          </button>
          {live && <span className="tv-live-badge"><i /> LIVE</span>}
          {tickStreamConnected && <span className="tv-pnl-chip live">Tick-by-tick</span>}
          {refreshing && <span className="tv-pnl-chip">Sync…</span>}
          {liveTick && (
            <span className="tv-pnl-chip live">
              {formatPrice(liveTick.bid, data.symbol)} / {formatPrice(liveTick.ask, data.symbol)}
            </span>
          )}
        </div>
      </div>
      <div className="tv-chart-toolbar tv-chart-toolbar-sub">
        <span className="tv-pnl-chip">Trades {data.pnl.totalTrades} · WR {data.pnl.winRate.toFixed(0)}%</span>
        <span className="tv-pnl-chip">Backtest {data.pnl.netPoints.toFixed(2)} pts</span>
        {data.account?.profit !== undefined && (
          <span className={`tv-pnl-chip live ${data.account.profit >= 0 ? 'pos' : 'neg'}`}>
            Account P&amp;L {data.account.profit.toFixed(2)}
          </span>
        )}
        {updatedAt && <span className="tv-pnl-chip">Bars {new Date(updatedAt).toLocaleTimeString()}</span>}
        <span className="tv-hint">
          Hover the Buy/Sell dot for entry, SL, and TP — lines stay on chart without price labels. Drag or Fit to explore.
        </span>
      </div>
      <div className="tv-chart-pane tv-chart-pane-price" ref={pricePaneRef}>
        <div className="tv-signal-labels-layer" aria-hidden={signalLabels.length === 0}>
          {signalLabels.map((label) => {
            const active = hoveredSignalKey === label.key;
            return (
              <div
                key={label.key}
                className="tv-signal-anchor"
                style={{ left: label.left, top: label.top }}
                onMouseEnter={() => lockSignalHover(label.key)}
                onMouseLeave={() => releaseSignalHover()}
              >
                <button
                  type="button"
                  className={`tv-signal-hit ${label.side === 'BUY' ? 'buy' : 'sell'}${active ? ' active' : ''}`}
                  aria-label={label.side === 'BUY' ? 'Buy signal' : 'Sell signal'}
                  onFocus={() => lockSignalHover(label.key)}
                  onBlur={() => releaseSignalHover()}
                />
                <div
                  className={`tv-signal-box ${label.side === 'BUY' ? 'buy' : 'sell'}${active ? ' active' : ''}`}
                  style={{
                    transform: label.side === 'SELL' ? 'translate(8px, calc(-100% - 10px))' : 'translate(8px, 4px)',
                  }}
                >
                  <strong>{label.side === 'BUY' ? 'Buy' : 'Sell'}</strong>
                  <div>Entry Price : {label.entry}</div>
                  <div>SL - {label.sl}</div>
                  <div>TP1 - {label.tp1}</div>
                  <div>TP2 - {label.tp2}</div>
                  {label.tp3 ? <div>TP3 - {label.tp3}</div> : null}
                </div>
              </div>
            );
          })}
        </div>
        <div className="tv-chart-host" ref={priceHost} />
      </div>
      {showRsiPanel && (
        <div className="tv-rsi-pane">
          <div className="tv-chart-label">RSI (14)</div>
          <div className="tv-rsi-host" ref={rsiHost} />
        </div>
      )}
    </div>
  );
});
