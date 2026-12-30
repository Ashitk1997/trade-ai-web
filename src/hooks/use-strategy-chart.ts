'use client';

import { normalizeSavedTimeframe } from '@/lib/trading-timeframes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChartPayload, LiveTick, TradingChartHandle } from '@/components/trading-chart';
import {
  type ChartParamsMode,
  paramsForStrategyFromStore,
  readChartLoadMode,
  readChartParamsMode,
  readStrategySetup,
  recordsEqual,
  subscribeStrategySetup,
  writeChartLoadMode,
  writeChartParamsMode,
  writeStrategySetup,
  type ChartLoadMode,
} from '@/lib/strategy-config-store';

export type StrategyId =
  | 'AI_MOMENTUM'
  | 'EMA_CROSS'
  | 'RSI_REVERSION'
  | 'SMC_GOLD_PRO'
  | 'SMC_GOLD_CHALLENGE'
  | 'EMA_200_CROSS'
  | 'LIQUIDITY_SWEEP'
  | 'SRR_SCALP'
  | 'MSM_SCALP'
  | 'SIDEWAYS_BREAKOUT'
  | 'SIDEWAYS_BREAKOUT_V2'
  | 'SIDEWAYS_BREAKOUT_V3'
  | 'SILVER_BULLET'
  | 'VOLATILITY_BREAKOUT'
  | 'BREAKOUT_RETEST_FIB'
  | 'PDH_PDL_FVG_FIB'
  | 'PDH_PDL_BREAKOUT_FVG'
  | 'PDH_PDL_MID_SWEEP'
  | 'ICHIMOKU_CLOUD'
  | 'FVG_IFVG'
  | 'GOLD_EMA_40_75'
  | 'GOLD_SCALP'
  | 'GOLD_SCALP_H1'
  | 'GOLD_SCALP_M5'
  | 'GOLD_SCALP_SWEEP'
  | 'RANGE_TRADING'
  | 'MTF_TREND_FOLLOWING'
  | 'SMART_SR_BREAKOUT'
  | 'XAUUSD_MRPC_SCALP'
  | 'XAUUSD_MRPC_SWING'
  | 'XAUUSD_MRPC_SWING_H4'
  | 'XAUUSD_SESSION_BREAKOUT';
type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};
export type StrategyDefinition = { id: StrategyId; name: string; description: string; defaults: Record<string, number> };

export type ChartPnlSnapshot = {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPoints: number;
  barsUsed: number;
};

const LIVE_REFRESH_MS = 30_000;
const LIVE_REFRESH_WITH_TICKS_MS = 60_000;

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

export { timeframeLabel } from '@/lib/trading-timeframes';

type StrategyChartOptions = {
  /** When false, skips live chart fetch, refresh, and tick stream (Strategies setup page). */
  loadChart?: boolean;
  /** When false, chart/tick APIs run only after manual loadChart (Chart screen). */
  autoLoadChart?: boolean;
  /** Chart page: read/write Auto vs Manual load preference (localStorage). */
  chartLoadModeControl?: boolean;
  /** Fixed strategy (a strategy's own page): wins over the saved setup. */
  strategyId?: string;
};

export function useStrategyChart(onChartPnl?: (snapshot: ChartPnlSnapshot) => void, options?: StrategyChartOptions) {
  const chartLoads = options?.loadChart !== false;
  const chartLoadModeControl = options?.chartLoadModeControl === true;
  const fixedStrategyId = options?.strategyId;
  const [chartLoadMode, setChartLoadModeState] = useState<ChartLoadMode>('manual');
  const autoLoadChart = chartLoadModeControl
    ? chartLoadMode === 'auto'
    : options?.autoLoadChart !== false;
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [strategyId, setStrategyId] = useState<StrategyId>('GOLD_SCALP');
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('5');
  const [params, setParams] = useState<Record<string, string>>({ movePercent: '0.05' });
  const [chartData, setChartData] = useState<ChartPayload | null>(null);
  const [chartSessionActive, setChartSessionActive] = useState(false);
  const [liveChart, setLiveChart] = useState(true);
  const [lastChartUpdate, setLastChartUpdate] = useState<number | null>(null);
  const [busy, setBusy] = useState('');
  const [chartRefreshing, setChartRefreshing] = useState(false);
  const [liveTick, setLiveTick] = useState<LiveTick | null>(null);
  const [tickStreamConnected, setTickStreamConnected] = useState(false);
  const [error, setError] = useState('');
  const chartRef = useRef<TradingChartHandle>(null);
  const chartLoadSeqRef = useRef(0);
  const pendingUiTickRef = useRef<LiveTick | null>(null);
  const uiTickFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncingFromStoreRef = useRef(false);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [chartViewLocked, setChartViewLocked] = useState(false);
  const [paramsMode, setParamsModeState] = useState<ChartParamsMode>('setup');
  const [setupHydrated, setSetupHydrated] = useState(false);

  const setParamsMode = useCallback((mode: ChartParamsMode) => {
    setParamsModeState(mode);
    writeChartParamsMode(mode);
  }, []);

  const setChartLoadMode = useCallback((mode: ChartLoadMode) => {
    setChartLoadModeState(mode);
    writeChartLoadMode(mode);
  }, []);

  const connected = useMemo(
    () => accounts.filter((account) => account.platform === 'MT5' && account.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const activeAccountId = accountId || connected[0]?.id || '';
  const activeAccount = connected.find((a) => a.id === activeAccountId);
  const selected = catalog.find((item) => item.id === strategyId);
  const strategyLabel = selected?.name ?? strategyId.replaceAll('_', ' ');

  const effectiveParams = useMemo(() => {
    if (!selected) return params;
    const defaults = Object.fromEntries(
      Object.entries(selected.defaults).map(([key, value]) => [key, String(value)]),
    );
    if (paramsMode === 'builtin') return defaults;
    return { ...defaults, ...params };
  }, [paramsMode, params, selected]);

  const chartConfigKey = useMemo(
    () => JSON.stringify({ strategyId, symbol: symbol.trim(), timeframe, params: effectiveParams, paramsMode, activeAccountId }),
    [strategyId, symbol, timeframe, effectiveParams, paramsMode, activeAccountId],
  );

  useEffect(() => {
    setChartViewLocked(false);
  }, [chartConfigKey]);

  const buildPayload = useCallback(() => {
    const numericParams: Record<string, number> = {};
    for (const [key, value] of Object.entries(effectiveParams)) numericParams[key] = Number(value);
    let historyFromDate: string | undefined;
    let historyToDate: string | undefined;
    if (strategyId === 'EMA_200_CROSS' && typeof sessionStorage !== 'undefined') {
      const syncStrategy = sessionStorage.getItem('tradeai.backtest.strategyId');
      const syncSymbol = sessionStorage.getItem('tradeai.backtest.symbol');
      if (syncStrategy === strategyId && syncSymbol === symbol.trim()) {
        historyFromDate = sessionStorage.getItem('tradeai.backtest.fromDate') ?? undefined;
        historyToDate = sessionStorage.getItem('tradeai.backtest.toDate') ?? undefined;
      }
    }
    const payloadTf =
      strategyId === 'GOLD_SCALP' || strategyId === 'GOLD_SCALP_SWEEP'
        ? 16388
        : strategyId === 'GOLD_SCALP_H1'
          ? 16385
          : strategyId === 'GOLD_SCALP_M5'
            ? 5
          : strategyId === 'XAUUSD_MRPC_SWING'
            ? 16385
          : strategyId === 'XAUUSD_MRPC_SWING_H4'
            ? 16388
          : strategyId === 'XAUUSD_MRPC_SCALP'
            ? 5
          : strategyId === 'XAUUSD_SESSION_BREAKOUT' || strategyId === 'BREAKOUT_RETEST_FIB' || strategyId === 'PDH_PDL_FVG_FIB' || strategyId === 'PDH_PDL_BREAKOUT_FVG' || strategyId === 'PDH_PDL_MID_SWEEP'
            ? 15
          : Number(timeframe);
    return {
      ...(activeAccountId ? { accountId: activeAccountId } : {}),
      strategyId,
      symbol: symbol.trim(),
      timeframe: payloadTf,
      maxBars: 1500,
      params: numericParams,
      ...(historyFromDate && historyToDate ? { historyFromDate, historyToDate } : {}),
    };
  }, [activeAccountId, strategyId, symbol, timeframe, effectiveParams]);

  const loadChart = useCallback(async (options?: { silent?: boolean }) => {
    const requestSeq = ++chartLoadSeqRef.current;
    const body = buildPayload();
    if (options?.silent) setChartRefreshing(true);
    else setBusy('chart');
    if (!options?.silent) setError('');
    try {
      const response = await fetch('/api/strategies/chart-data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(options?.silent ? { 'x-skip-api-loader': '1' } : {}),
        },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (requestSeq !== chartLoadSeqRef.current) return;
      if (!response.ok) {
        if (!options?.silent) setError(errorMessage(payload.message, 'Chart data could not be loaded.'));
        return;
      }
      setChartData(payload as ChartPayload);
      setChartSessionActive(true);
      setLastChartUpdate(Date.now());
      onChartPnl?.({
        totalTrades: payload.pnl.totalTrades,
        wins: payload.pnl.wins,
        losses: payload.pnl.losses,
        winRate: payload.pnl.winRate,
        netPoints: payload.pnl.netPoints,
        barsUsed: payload.bars?.length ?? 0,
      });
    } catch {
      if (requestSeq !== chartLoadSeqRef.current) return;
      if (!options?.silent) setError('Chart request timed out or failed.');
    } finally {
      if (requestSeq !== chartLoadSeqRef.current) return;
      if (options?.silent) setChartRefreshing(false);
      else setBusy('');
    }
  }, [buildPayload, onChartPnl]);

  useEffect(() => {
    if (strategyId !== 'EMA_200_CROSS') return;
    const onSync = () => {
      void loadChart({ silent: true });
    };
    window.addEventListener('tradeai-backtest-sync', onSync);
    return () => window.removeEventListener('tradeai-backtest-sync', onSync);
  }, [loadChart, strategyId]);

  useEffect(() => {
    const stored = readStrategySetup();
    const mode = readChartParamsMode();
    if (chartLoadModeControl) setChartLoadModeState(readChartLoadMode());
    setParamsModeState(mode);
    if (stored) {
      if (stored.strategyId) setStrategyId(stored.strategyId);
      if (stored.symbol) setSymbol(stored.symbol);
      if (stored.timeframe) setTimeframe(stored.timeframe);
      if (stored.accountId) setAccountId(stored.accountId);
    }
    if (fixedStrategyId) setStrategyId(fixedStrategyId as StrategyId);
    setSetupHydrated(true);
  }, [chartLoadModeControl, fixedStrategyId]);

  useEffect(() => {
    void Promise.all([
      fetch('/api/strategies/catalog').then((r) => r.json()),
      fetch('/api/brokers/accounts', { cache: 'no-store' }).then((r) => r.json()),
    ]).then(([catalogRows, accountRows]) => {
      if (Array.isArray(catalogRows)) {
        setCatalog(catalogRows);
        // The platform owner can hide a strategy: a chart that starts on it moves to the first open one.
        const open = catalogRows as StrategyDefinition[];
        if (open.length && !fixedStrategyId) setStrategyId((current) => (open.some((row) => row.id === current) ? current : open[0].id));
      }
      if (Array.isArray(accountRows)) setAccounts(accountRows);
    }).catch(() => undefined);
  }, [fixedStrategyId]);

  const profileSyncKeyRef = useRef('');
  const selectionKey = `${strategyId}|${symbol.trim()}|${timeframe}`;

  useEffect(() => {
    if (!setupHydrated || paramsMode !== 'setup' || !chartLoads) return;
    const syncKey = `${strategyId}|${symbol.trim().toUpperCase()}|${timeframe}`;
    if (profileSyncKeyRef.current === syncKey && catalog.length === 0) return;
    const definition = catalog.find((item) => item.id === strategyId);
    if (!definition) return;
    let cancelled = false;
    void fetch('/api/strategies/profiles', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Array<{ strategyId: StrategyId; symbol: string; timeframe?: number; params?: Record<string, number> }>) => {
        if (cancelled || !Array.isArray(rows)) return;
        const sym = symbol.trim().toUpperCase();
        const tf = Number(timeframe);
        const match =
          rows.find(
            (row) => row.strategyId === strategyId
              && row.symbol?.trim().toUpperCase() === sym
              && Number(normalizeSavedTimeframe(row.timeframe ?? 5)) === tf,
          )
          ?? rows.find(
            (row) => row.strategyId === strategyId && row.symbol?.trim().toUpperCase() === sym,
          );
        profileSyncKeyRef.current = syncKey;
        if (!match?.params) return;
        syncingFromStoreRef.current = true;
        const next: Record<string, string> = paramsForStrategyFromStore(strategyId, definition.defaults);
        for (const [key, value] of Object.entries(match.params)) next[key] = String(value);
        setParams((current) => (recordsEqual(current, next) ? current : next));
        window.setTimeout(() => {
          syncingFromStoreRef.current = false;
        }, 0);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [setupHydrated, paramsMode, chartLoads, strategyId, symbol, timeframe, catalog]);

  useEffect(() => {
    if (!selected || !setupHydrated) return;
    if (paramsMode === 'builtin') {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(selected.defaults)) next[key] = String(value);
      setParams(next);
      return;
    }
    setParams(paramsForStrategyFromStore(strategyId, selected.defaults));
  }, [strategyId, selected, paramsMode, setupHydrated]);

  useEffect(() => {
    if (!chartLoads || !setupHydrated) return;
    profileSyncKeyRef.current = '';
    setChartViewLocked(false);
    setChartData(null);
    setChartSessionActive(false);
  }, [selectionKey, chartLoads, setupHydrated]);

  const selectStrategy = useCallback(
    (id: StrategyId) => {
      if (id === strategyId) return;
      profileSyncKeyRef.current = '';
      setChartViewLocked(false);
      setStrategyId(id);
      if (id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP') setTimeframe('16388');
      else if (id === 'GOLD_SCALP_H1') setTimeframe('16385');
        else if (id === 'GOLD_SCALP_M5') setTimeframe('5');
      else if (id === 'XAUUSD_MRPC_SCALP') setTimeframe('5');
      else if (id === 'XAUUSD_MRPC_SWING') setTimeframe('16385');
      else if (id === 'XAUUSD_MRPC_SWING_H4') setTimeframe('16388');
      else if (id === 'BREAKOUT_RETEST_FIB' || id === 'PDH_PDL_FVG_FIB' || id === 'PDH_PDL_BREAKOUT_FVG' || id === 'PDH_PDL_MID_SWEEP' || id === 'XAUUSD_SESSION_BREAKOUT' || id === 'GOLD_EMA_40_75') setTimeframe('15');
      writeStrategySetup({
        strategyId: id,
        ...(id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP'
          ? { timeframe: '16388' }
          : id === 'GOLD_SCALP_H1'
            ? { timeframe: '16385' }
          : id === 'GOLD_SCALP_M5'
            ? { timeframe: '5' }
          : id === 'XAUUSD_MRPC_SCALP'
            ? { timeframe: '5' }
          : id === 'XAUUSD_MRPC_SWING'
            ? { timeframe: '16385' }
          : id === 'XAUUSD_MRPC_SWING_H4'
            ? { timeframe: '16388' }
          : id === 'BREAKOUT_RETEST_FIB' || id === 'PDH_PDL_FVG_FIB' || id === 'PDH_PDL_BREAKOUT_FVG' || id === 'PDH_PDL_MID_SWEEP' || id === 'XAUUSD_SESSION_BREAKOUT' || id === 'GOLD_EMA_40_75'
            ? { timeframe: '15' }
            : {}),
      }, { broadcast: true });
    },
    [strategyId],
  );

  const selectTimeframe = useCallback(
    (value: string) => {
      if (value === timeframe) return;
      profileSyncKeyRef.current = '';
      setChartViewLocked(false);
      setTimeframe(value);
      writeStrategySetup({ timeframe: value }, { broadcast: true });
    },
    [timeframe],
  );

  const selectSymbol = useCallback(
    (value: string) => {
      const next = value.trim();
      if (next === symbol.trim()) return;
      profileSyncKeyRef.current = '';
      setChartViewLocked(false);
      setSymbol(next);
      writeStrategySetup({ symbol: next }, { broadcast: true });
    },
    [symbol],
  );

  const applySetupFromStore = useCallback(() => {
    const stored = readStrategySetup();
    if (!stored) return;
    syncingFromStoreRef.current = true;
    try {
      const targetId = stored.strategyId;
      const definition = catalog.find((item) => item.id === targetId);
      if (paramsMode === 'setup' && definition) {
        const nextParams = paramsForStrategyFromStore(targetId, definition.defaults);
        setParams((current) => (recordsEqual(current, nextParams) ? current : nextParams));
      }
      if (stored.symbol) setSymbol((s) => (s === stored.symbol ? s : stored.symbol));
      if (stored.timeframe) setTimeframe((t) => (t === stored.timeframe ? t : stored.timeframe));
      if (stored.strategyId) setStrategyId((id) => (id === stored.strategyId ? id : stored.strategyId));
      if (stored.accountId) setAccountId((id) => (id === stored.accountId ? id : stored.accountId));
    } finally {
      window.setTimeout(() => {
        syncingFromStoreRef.current = false;
      }, 0);
    }
  }, [catalog, paramsMode]);

  useEffect(() => {
    if (!setupHydrated || !chartLoads) return;
    return subscribeStrategySetup(() => {
      if (paramsMode !== 'setup') return;
      applySetupFromStore();
    });
  }, [setupHydrated, chartLoads, paramsMode, applySetupFromStore]);

  useEffect(() => {
    if (!setupHydrated) return;
    if (syncingFromStoreRef.current) return;
    if (chartLoads && paramsMode === 'builtin') return;
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => {
      writeStrategySetup({
        strategyId,
        symbol: symbol.trim(),
        timeframe,
        accountId: activeAccountId,
        paramsForStrategy: { id: strategyId, params },
      });
    }, 450);
    return () => {
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    };
  }, [strategyId, symbol, timeframe, activeAccountId, params, setupHydrated, chartLoads, paramsMode]);

  useEffect(() => {
    if (!chartLoads || !setupHydrated || !autoLoadChart) return;
    void loadChart();
  }, [chartLoads, setupHydrated, autoLoadChart, loadChart]);

  useEffect(() => {
    if (!chartLoads || !activeAccountId || !setupHydrated || !selected) return;
    if (!autoLoadChart && !chartSessionActive) return;
    if (chartViewLocked && chartSessionActive) return;
    const timer = window.setTimeout(() => {
      void loadChart(chartSessionActive ? { silent: true } : undefined);
    }, chartSessionActive ? 350 : 0);
    return () => window.clearTimeout(timer);
  }, [chartConfigKey, chartSessionActive, loadChart, setupHydrated, selected, chartLoads, chartViewLocked, autoLoadChart]);

  useEffect(() => {
    if (!chartLoads || !liveChart || !chartSessionActive || !activeAccountId || chartViewLocked) return;
    const intervalMs = tickStreamConnected ? LIVE_REFRESH_WITH_TICKS_MS : LIVE_REFRESH_MS;
    const timer = window.setInterval(() => { void loadChart({ silent: true }); }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveChart, chartSessionActive, activeAccountId, chartConfigKey, loadChart, tickStreamConnected, chartViewLocked, chartLoads]);

  useEffect(() => {
    if (!chartLoads || !liveChart || !chartSessionActive || !activeAccountId || !symbol.trim()) {
      setLiveTick(null);
      setTickStreamConnected(false);
      return;
    }

    let closed = false;
    let retryMs = 2000;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | null = null;
    let lastTickAt = 0;
    const clearLiveTick = () => {
      lastTickAt = 0;
      pendingUiTickRef.current = null;
      if (uiTickFlushRef.current) clearTimeout(uiTickFlushRef.current);
      uiTickFlushRef.current = null;
      setLiveTick(null);
    };
    clearLiveTick();
    const staleTimer = setInterval(() => {
      if (lastTickAt && Date.now() - lastTickAt >= 8_000) clearLiveTick();
    }, 1_000);

    const connect = () => {
      if (closed) return;
      const qs = new URLSearchParams({ accountId: activeAccountId, symbol: symbol.trim() });
      source = new EventSource(`/api/strategies/tick-stream?${qs.toString()}`);
      source.onopen = () => {
        setTickStreamConnected(true);
        retryMs = 2000;
      };
      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as LiveTick & { type?: string; source?: string; message?: string };
          if (payload.type === 'ready') {
            setTickStreamConnected(true);
            return;
          }
          if (payload.type === 'error') {
            setTickStreamConnected(false);
            clearLiveTick();
            setError(payload.message ?? 'Tick stream error.');
            return;
          }
          if (typeof payload.bid === 'number' && typeof payload.ask === 'number') {
            lastTickAt = Date.now();
            const tick: LiveTick = {
              bid: payload.bid,
              ask: payload.ask,
              mid: payload.mid ?? (payload.bid + payload.ask) / 2,
              source: payload.source,
              time: typeof payload.time === 'number' ? payload.time : undefined,
            };
            chartRef.current?.applyTick(tick);
            pendingUiTickRef.current = tick;
            if (!uiTickFlushRef.current) {
              uiTickFlushRef.current = setTimeout(() => {
                if (pendingUiTickRef.current) setLiveTick(pendingUiTickRef.current);
                uiTickFlushRef.current = null;
              }, 120);
            }
          }
        } catch {
          /* ignore */
        }
      };
      source.onerror = () => {
        setTickStreamConnected(false);
        clearLiveTick();
        source?.close();
        source = null;
        if (closed) return;
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(Math.floor(retryMs * 1.4), 20_000);
      };
    };

    connect();

    return () => {
      closed = true;
      clearInterval(staleTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (uiTickFlushRef.current) clearTimeout(uiTickFlushRef.current);
      uiTickFlushRef.current = null;
      pendingUiTickRef.current = null;
      setTickStreamConnected(false);
      source?.close();
    };
  }, [liveChart, chartSessionActive, activeAccountId, symbol, chartLoads]);

  return {
    catalog,
    connected,
    strategyId,
    setStrategyId: selectStrategy,
    accountId,
    setAccountId,
    activeAccountId,
    activeAccount,
    symbol,
    setSymbol: selectSymbol,
    timeframe,
    setTimeframe: selectTimeframe,
    params,
    setParams,
    selected,
    strategyLabel,
    chartData,
    chartRef,
    liveChart,
    setLiveChart,
    lastChartUpdate,
    busy,
    chartRefreshing,
    liveTick,
    tickStreamConnected,
    error,
    chartViewLocked,
    setChartViewLocked,
    loadChart,
    buildPayload,
    chartSessionActive,
    chartLoadMode,
    setChartLoadMode,
    chartLoadModeControl,
    paramsMode,
    setParamsMode,
    selectionKey,
  };
}
