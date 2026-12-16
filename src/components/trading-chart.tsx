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
import {
  Crosshair,
  Magnet,
  Minus,
  Ruler,
  TrendingUp,
  Type,
} from 'lucide-react';
import { CHART_THEME } from '@/lib/chart-theme';
import { timeframeLabel as chartTimeframeLabel } from '@/lib/trading-timeframes';

const TV_RANGE_PRESETS: Array<{ id: string; bars: number }> = [
  { id: '1D', bars: 288 },
  { id: '5D', bars: 960 },
  { id: '1M', bars: 2200 },
  { id: '3M', bars: 3200 },
  { id: '6M', bars: 4500 },
  { id: 'YTD', bars: 3500 },
  { id: '1Y', bars: 5000 },
  { id: 'ALL', bars: 99_999 },
];

export type ChartTradeSetup = {
  time: number;
  side: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3?: number;
};

type ChartFibLevel = {
  ratio: number;
  price: number;
  label: string;
  tone: string;
  color: string;
};

type ChartFibZone = {
  id: string;
  fromTime: number;
  toTime: number;
  top: number;
  bottom: number;
  fill: string;
  border: string;
  label?: string;
};

type ChartFibDrawing = {
  anchorTime: number;
  endTime: number;
  swingHigh: number;
  swingLow: number;
  levels: ChartFibLevel[];
  zones: ChartFibZone[];
  side?: 'BUY' | 'SELL';
  breakoutLevel?: number;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit1?: number;
  takeProfit2?: number;
  takeProfit3?: number;
};

export type ChartPayload = {
  symbol: string;
  timeframe: number;
  strategyId: string;
  bars: Array<{ time: number; timeUtc?: number; open: number; high: number; low: number; close: number }>;
  overlays: Array<{ id: string; title: string; color: string; lineStyle?: number; points: Array<{ time: number; value: number }> }>;
  rsi: Array<{ time: number; value: number }>;
  markers: Array<{ time: number; position: 'aboveBar' | 'belowBar'; shape: 'arrowUp' | 'arrowDown' | 'circle'; text: string; color: string }>;
  tradeSetups?: ChartTradeSetup[];
  signalNote?: string;
  showRsi?: boolean;
  fibDrawing?: ChartFibDrawing;
  /** Filled rectangles (e.g. PDH–PDL range, FVG zones). */
  boxes?: ChartFibZone[];
  pnl: { totalTrades: number; wins: number; losses: number; winRate: number; netPoints: number };
  account?: { balance?: number; equity?: number; profit?: number; currency?: string };
  dataSource?: 'mt5' | 'public';
  dataSourceNote?: string;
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

type PlacedFibLine = {
  key: string;
  top: number;
  color: string;
  title: string;
  right: number;
};

type PlacedFibZone = {
  key: string;
  left: number;
  width: number;
  top: number;
  height: number;
  fill: string;
  border: string;
  label?: string;
};

type PlacedFibOverlay = {
  vline: { left: number; top: number; height: number } | null;
  lines: PlacedFibLine[];
  zones: PlacedFibZone[];
};

/** Time of the bar nearest to `time` (box edges may fall between bars, e.g. a day start). */
function nearestBarTime(bars: Array<{ time: number }>, time: number): number | null {
  if (!bars.length) return null;
  let lo = 0;
  let hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].time < time) lo = mid + 1;
    else hi = mid;
  }
  const after = bars[lo];
  const before = bars[Math.max(0, lo - 1)];
  return Math.abs(after.time - time) <= Math.abs(time - before.time) ? after.time : before.time;
}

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

/** Bar times are broker server time; `timeUtc` on the closest bar at or before gives the real UTC time. */
function barTimeToUtc(bars: ChartPayload['bars'], time: number): number {
  for (let i = bars.length - 1; i >= 0; i -= 1) {
    const { time: barTime, timeUtc } = bars[i];
    if (timeUtc && (barTime <= time || i === 0)) return time - (barTime - timeUtc);
  }
  return time;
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
    16390: 21600,
    16392: 28800,
    16396: 43200,
    16408: 86400,
    32769: 604800,
    49153: 2592000,
  };
  if (map[timeframe]) return map[timeframe];
  if (timeframe >= 1 && timeframe <= 1440) return timeframe * 60;
  return 300;
}

function priceFormatForSymbol(symbol: string) {
  const upper = symbol.toUpperCase();
  if (upper === 'XAUUSD') {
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
  const [fibOverlay, setFibOverlay] = useState<PlacedFibOverlay | null>(null);
  const [boxOverlay, setBoxOverlay] = useState<PlacedFibZone[]>([]);
  const [hoveredSignalKey, setHoveredSignalKey] = useState<string | null>(null);
  const [activeRange, setActiveRange] = useState('1M');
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

    const boxes: PlacedFibZone[] = [];
    if (chartData.boxes?.length) {
      const sortedBars = chartData.bars;
      for (const box of chartData.boxes) {
        const fromBar = nearestBarTime(sortedBars, box.fromTime);
        const toBar = nearestBarTime(sortedBars, box.toTime);
        if (fromBar === null || toBar === null) continue;
        const x1 = chart.timeScale().timeToCoordinate(toTime(fromBar));
        const x2 = chart.timeScale().timeToCoordinate(toTime(toBar));
        const yTop = series.priceToCoordinate(box.top);
        const yBottom = series.priceToCoordinate(box.bottom);
        if (x1 === null || x2 === null || yTop === null || yBottom === null) continue;
        const left = Math.min(x1, x2);
        const width = Math.max(4, Math.abs(x2 - x1));
        if (left > paneWidth || left + width < 0) continue;
        boxes.push({
          key: box.id,
          left,
          width,
          top: Math.min(yTop, yBottom),
          height: Math.max(2, Math.abs(yBottom - yTop)),
          fill: box.fill,
          border: box.border,
          label: box.label,
        });
      }
    }
    setBoxOverlay(boxes);

    const fib = chartData.fibDrawing;
    if (!fib || chartData.strategyId !== 'BREAKOUT_RETEST_FIB') {
      setFibOverlay(null);
      return;
    }

    const xAnchor = chart.timeScale().timeToCoordinate(toTime(fib.anchorTime));
    const xEnd = chart.timeScale().timeToCoordinate(toTime(fib.endTime));
    const yHigh = series.priceToCoordinate(fib.swingHigh);
    const yLow = series.priceToCoordinate(fib.swingLow);
    if (xAnchor === null || xEnd === null || yHigh === null || yLow === null) {
      setFibOverlay(null);
      return;
    }

    const zoneLeft = Math.min(xAnchor, xEnd);
    const zoneWidth = Math.max(12, Math.abs(xEnd - xAnchor));
    const vTop = Math.min(yHigh, yLow);
    const vHeight = Math.abs(yLow - yHigh);

    const lines: PlacedFibLine[] = [];
    for (const level of fib.levels) {
      const y = series.priceToCoordinate(level.price);
      if (y === null) continue;
      lines.push({
        key: `fib-${level.ratio}`,
        top: y,
        color: level.color,
        title: `${level.label} · ${formatPrice(level.price, chartData.symbol)}`,
        right: Math.max(8, paneWidth - 108),
      });
    }

    const zones: PlacedFibZone[] = [];
    for (const zone of fib.zones) {
      const xZ1 = chart.timeScale().timeToCoordinate(toTime(zone.fromTime));
      const xZ2 = chart.timeScale().timeToCoordinate(toTime(zone.toTime));
      const yt = series.priceToCoordinate(zone.top);
      const yb = series.priceToCoordinate(zone.bottom);
      if (xZ1 === null || xZ2 === null || yt === null || yb === null) continue;
      const left = Math.min(xZ1, xZ2);
      const width = Math.max(12, Math.abs(xZ2 - xZ1));
      const top = Math.min(yt, yb);
      const height = Math.max(3, Math.abs(yb - yt));
      zones.push({
        key: zone.id,
        left,
        width,
        top,
        height,
        fill: zone.fill,
        border: zone.border,
        label: zone.label,
      });
    }

    setFibOverlay({
      vline: { left: xAnchor, top: vTop, height: vHeight },
      lines,
      zones: zones.length ? zones : [
        {
          key: 'fib-span-fallback',
          left: zoneLeft,
          width: zoneWidth,
          top: vTop,
          height: vHeight,
          fill: 'rgba(255, 152, 0, 0.06)',
          border: 'rgba(255, 152, 0, 0.22)',
        },
      ],
    });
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
    setActiveRange('ALL');
  }, [resizeCharts, notifyViewLock]);

  const applyRangePreset = useCallback(
    (id: string) => {
      const chart = priceChartRef.current;
      const chartData = dataRef.current;
      setActiveRange(id);
      if (!chart || !chartData?.bars.length) return;
      if (id === 'ALL') {
        fitChart();
        return;
      }
      const preset = TV_RANGE_PRESETS.find((row) => row.id === id);
      const cap = preset?.bars ?? 500;
      const last = chartData.bars.length - 1;
      const from = Math.max(0, last - Math.min(cap, chartData.bars.length));
      programmaticScrollRef.current = true;
      userPannedRef.current = true;
      notifyViewLock(true);
      try {
        chart.timeScale().setVisibleLogicalRange({ from, to: last + 8 });
        rsiChartRef.current?.timeScale().setVisibleLogicalRange({ from, to: last + 8 });
      } catch {
        fitChart();
      }
    },
    [fitChart, notifyViewLock],
  );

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
        background: { type: ColorType.Solid, color: CHART_THEME.background },
        textColor: CHART_THEME.text,
        fontSize: 12,
        fontFamily: 'Manrope, Segoe UI Variable, sans-serif',
      },
      grid: {
        vertLines: { color: CHART_THEME.grid, style: 1 },
        horzLines: { color: CHART_THEME.grid, style: 1 },
      },
      rightPriceScale: {
        visible: true,
        borderVisible: true,
        borderColor: CHART_THEME.border,
        scaleMargins: { top: 0.08, bottom: 0.12 },
      },
      localization: {
        timeFormatter: (time: number) => formatChartIst(barTimeToUtc(dataRef.current?.bars ?? [], time)),
      },
      timeScale: {
        borderColor: CHART_THEME.border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 12,
        barSpacing: 8,
        minBarSpacing: 3,
        fixLeftEdge: false,
        fixRightEdge: false,
        shiftVisibleRangeOnNewBar: false,
        lockVisibleTimeRangeOnResize: fillParent,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: CHART_THEME.crosshair, width: 1, style: 2, labelBackgroundColor: CHART_THEME.crosshairLabel },
        horzLine: { color: CHART_THEME.crosshair, width: 1, style: 2, labelBackgroundColor: CHART_THEME.crosshairLabel },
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
      upColor: CHART_THEME.candleUp,
      downColor: CHART_THEME.candleDown,
      borderUpColor: CHART_THEME.candleUp,
      borderDownColor: CHART_THEME.candleDown,
      wickUpColor: CHART_THEME.candleUp,
      wickDownColor: CHART_THEME.candleDown,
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
      color: CHART_THEME.bid,
      lineStyle: 2,
      title: 'Bid',
    });
    tickAskLineRef.current = priceChart.addSeries(LineSeries, {
      ...tickLineBase,
      color: CHART_THEME.ask,
      lineStyle: 2,
      title: 'Ask',
    });
    tickMidLineRef.current = priceChart.addSeries(LineSeries, {
      color: CHART_THEME.liveMid,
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
        color: CHART_THEME.candleUp,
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
      <div className="tv-chart-empty tv-chart-empty-terminal">
        <strong>Loading chart…</strong>
        <p>Pick symbol and strategy — candles load from MT5 or public market data.</p>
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
    <div
      className={`tv-chart-stack tv-terminal-chart ${size === 'pro' ? 'tv-chart-pro' : ''}${fillParent ? ' tv-chart-fill' : ''}`}
      ref={wrapRef}
    >
      <div className="tv-legend-bar">
        {legend && (
          <div className="tv-ohlc-legend tv-ohlc-legend-tv">
            <span className="tv-ohlc-sym">{data.symbol}</span>
            <span className="tv-ohlc-sep">·</span>
            <span>{timeframeLabel(data.timeframe)}</span>
            <span>O<b>{formatPrice(legend.open, data.symbol)}</b></span>
            <span>H<b>{formatPrice(legend.high, data.symbol)}</b></span>
            <span>L<b>{formatPrice(legend.low, data.symbol)}</b></span>
            <span>C<b>{formatPrice(legend.close, data.symbol)}</b></span>
            {delta !== null && delta !== undefined && (
              <span className={`tv-ohlc-delta ${deltaClass}`}>
                {delta >= 0 ? '+' : ''}
                {formatPrice(delta, data.symbol)}
              </span>
            )}
            <span className="tv-ohlc-meta">
              Candle closes <strong>{candleCountdown || '—'}</strong>
            </span>
          </div>
        )}
        <div className="tv-chart-toolbar-actions">
          <span className="tv-pnl-chip">WR {data.pnl.winRate.toFixed(0)}%</span>
          <span className="tv-pnl-chip">{data.pnl.netPoints.toFixed(1)} pts</span>
          {data.dataSource === 'public' && <span className="tv-pnl-chip">Delayed</span>}
          {live && <span className="tv-live-badge"><i /> LIVE</span>}
          {tickStreamConnected && <span className="tv-pnl-chip live">Ticks</span>}
          {refreshing && <span className="tv-pnl-chip">Sync…</span>}
          {liveTick && (
            <span className="tv-pnl-chip live">
              {liveTick.source === 'poll' ? 'Fallback · ' : ''}
              {formatPrice(liveTick.bid, data.symbol)} / {formatPrice(liveTick.ask, data.symbol)}
            </span>
          )}
          <button type="button" className="tv-chart-btn" onClick={fitChart} title="Fit all bars">
            Reset
          </button>
          <button type="button" className="tv-chart-btn tv-chart-btn-accent" onClick={scrollToRealtime} title="Scroll to latest bar">
            Go to realtime
          </button>
        </div>
      </div>
      <div className="tv-terminal-main">
        <aside className="tv-draw-rail" aria-label="Drawing tools">
          {[
            { Icon: Crosshair, label: 'Crosshair' },
            { Icon: TrendingUp, label: 'Trend line' },
            { Icon: Minus, label: 'Horizontal line' },
            { Icon: Type, label: 'Text' },
            { Icon: Ruler, label: 'Measure' },
            { Icon: Magnet, label: 'Magnet' },
          ].map(({ Icon, label }) => (
            <button key={label} type="button" className="tv-draw-btn" title={`${label} (view only)`} aria-label={label}>
              <Icon size={16} strokeWidth={1.65} />
            </button>
          ))}
        </aside>
        <div className="tv-chart-pane tv-chart-pane-price" ref={pricePaneRef}>
          <div className="tv-watermark" aria-hidden>
            Trade <b>Nexus</b> AI
          </div>
        <div className="tv-fib-layer" aria-hidden={!fibOverlay && boxOverlay.length === 0}>
          {boxOverlay.map((zone) => (
            <div
              key={zone.key}
              className="tv-fib-zone"
              style={{
                left: zone.left,
                width: zone.width,
                top: zone.top,
                height: zone.height,
                background: zone.fill,
                borderColor: zone.border,
              }}
            >
              {zone.label ? <span className="tv-fib-zone-label">{zone.label}</span> : null}
            </div>
          ))}
          {fibOverlay?.zones.map((zone) => (
            <div
              key={zone.key}
              className="tv-fib-zone"
              style={{
                left: zone.left,
                width: zone.width,
                top: zone.top,
                height: zone.height,
                background: zone.fill,
                borderColor: zone.border,
              }}
            >
              {zone.label ? <span className="tv-fib-zone-label">{zone.label}</span> : null}
            </div>
          ))}
          {fibOverlay?.vline ? (
            <div
              className="tv-fib-vline"
              style={{
                left: fibOverlay.vline.left,
                top: fibOverlay.vline.top,
                height: fibOverlay.vline.height,
              }}
            />
          ) : null}
          {fibOverlay?.lines.map((line) => (
            <div key={line.key} className="tv-fib-hline-wrap" style={{ top: line.top }}>
              <div className="tv-fib-hline" style={{ borderColor: line.color }} />
              <span className="tv-fib-hline-label" style={{ left: line.right, color: line.color }}>
                {line.title}
              </span>
            </div>
          ))}
        </div>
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
      </div>
      <footer className="tv-range-bar">
        <div className="tv-range-tabs" role="tablist" aria-label="Chart range">
          {TV_RANGE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={activeRange === preset.id}
              className={`tv-range-tab${activeRange === preset.id ? ' active' : ''}`}
              onClick={() => applyRangePreset(preset.id)}
            >
              {preset.id}
            </button>
          ))}
        </div>
        <span className="tv-range-clock">{new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
      </footer>
      {showRsiPanel && (
        <div className="tv-rsi-pane">
          <div className="tv-chart-label">RSI (14)</div>
          <div className="tv-rsi-host" ref={rsiHost} />
        </div>
      )}
    </div>
  );
});
