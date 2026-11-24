'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleAlert,
  ExternalLink,
  LoaderCircle,
  Pause,
  Play,
  Radio,
  Shield,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { BrokerTradeHistoryPanel } from './broker-trade-history-panel';
import { OpenPositionsPanel } from './open-positions-panel';
import { AutoTradeAccountCards } from './auto-trade-account-cards';
import { ChallengePlanPanel } from './challenge-plan-panel';
import {
  readChallengeStartDateIst,
  readChallengeTier,
  subscribeChallengePrefs,
  writeChallengePrefs,
  type ChallengeCapitalTier,
  type ChallengeLiveSnapshot,
} from '@/lib/challenge-plan';
import {
  effectiveNumericParamsForStrategy,
  subscribeStrategySetup,
} from '@/lib/strategy-config-store';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { TRADING_TIMEFRAME_OPTIONS, timeframeLabel } from '@/lib/trading-timeframes';

type StrategyId =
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
  | 'GOLD_SCALP'
  | 'GOLD_SCALP_H1'
  | 'GOLD_SCALP_M5'
  | 'GOLD_SCALP_SWEEP'
  | 'RANGE_TRADING'
  | 'MTF_TREND_FOLLOWING'
  | 'SMART_SR_BREAKOUT'
  | 'XAUUSD_MRPC_SCALP';

/** One setting: what the engine does each ~45s cycle. */
type EngineRunMode = 'off' | 'trade' | 'telegram' | 'both';

const RUN_MODE_LABELS: Record<EngineRunMode, string> = {
  off: 'Off (save settings only)',
  trade: 'MT5 auto trade only',
  telegram: 'Telegram alerts only',
  both: 'MT5 auto trade + Telegram (together)',
};

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};
type StrategyDefinition = { id: StrategyId; name: string; description: string; defaults: Record<string, number> };
type AutoTradeLogEntry = { at: string; kind: string; message: string };
type AutoTradeSession = {
  id: string;
  accountId: string;
  enabled: boolean;
  symbol: string;
  volume: number;
  strategyId: StrategyId;
  telegramStrategyId?: StrategyId;
  telegramWatchStrategies?: Array<{ strategyId: StrategyId; timeframe?: number; alertsEnabled?: boolean }>;
  strategyParams?: Record<string, number>;
  timeframe?: number;
  telegramTimeframe?: number;
  stopLossPoints?: number;
  takeProfitPoints?: number;
  takeProfit2Points?: number;
  takeProfit3Points?: number;
  trailBufferPoints?: number;
  enableTargetTrailing?: boolean;
  trailPeakLockPct?: number;
  trailStepTriggerPoints?: number;
  trailStepSlPoints?: number;
  trailMinProfitLockPoints?: number;
  trailMinProfitLockPeakPoints?: number;
  enablePyramidLayers?: boolean;
  pyramidMaxLayers?: number;
  pyramidStepPoints?: number;
  pyramidSetup?: { layerCount?: number; side?: string; lastLayerEntryPrice?: number };
  takeProfitMoney?: number;
  dailyProfitPointsTarget?: number;
  enableProfitProtect?: boolean;
  profitProtectMinPoints?: number;
  profitProtectRetracePct?: number;
  profitProtectBookPct?: number;
  realizedPointsToday?: number;
  closeOnOppositeSignal?: boolean;
  lastSignal?: 'BUY' | 'SELL' | 'HOLD';
  lastSignalAt?: string;
  lastBid?: number;
  lastAsk?: number;
  lastError?: string;
  lastTradeAt?: string;
  lastOrderTicket?: number;
  tradesToday: number;
  maxTradesPerDay?: number;
  lastRunAt?: string;
  openPositionCount?: number;
  openPositions?: Array<{ ticket: number; side: string; volume: number; profit?: number; priceOpen: number; symbol?: string }>;
  executionsToday?: number;
  activityLog?: AutoTradeLogEntry[];
  telegramAlertsEnabled?: boolean;
  telegramChatId?: string;
  telegramConfigured?: boolean;
  challengePlan?: {
    tier?: ChallengeCapitalTier;
    tierLabel?: string;
    startDateIst?: string;
    dayIndex: number;
    dailyProfitTargetUsd: number;
    targetBalanceUsd: number;
    lotSize: number;
    opensToday: number;
    maxOpensPerDay: number;
    realizedUsdToday: number;
    planBalanceUsd: number;
    complete: boolean;
    stopLossPips: number;
    blockReason?: string;
  };
  challengeTier?: ChallengeCapitalTier;
  enableCapitalGrowthMode?: boolean;
  capitalGrowthMinProfitUsd?: number;
  capitalGrowthMaxOpen?: number;
  capitalGrowthBaseLot?: number;
  capitalGrowthEquityLotTiers?: boolean;
  capitalGrowthContinuousEntry?: boolean;
  capitalGrowthAutoFlip?: boolean;
  capitalGrowthPlan?: {
    minProfitUsd: number;
    maxOpen: number;
    baseLot: number;
    lotSize: number;
    equityUsd?: number;
  };
};

function flagsFromRunMode(mode: EngineRunMode) {
  return {
    enabled: mode === 'trade' || mode === 'both',
    telegramAlertsEnabled: mode === 'telegram' || mode === 'both',
  };
}

function runModeFromSession(row: AutoTradeSession | null): EngineRunMode {
  if (!row) return 'both';
  const tg = Boolean(row.telegramAlertsEnabled);
  const tr = Boolean(row.enabled);
  if (tr && tg) return 'both';
  if (tr) return 'trade';
  if (tg) return 'telegram';
  return 'off';
}

function sessionIsActive(row: AutoTradeSession | null): boolean {
  if (!row) return false;
  return Boolean(row.enabled) || Boolean(row.telegramAlertsEnabled);
}

/** After Stop, run mode shows Off — Start still uses a real mode (not save-only). */
function effectiveStartMode(mode: EngineRunMode): EngineRunMode {
  if (mode !== 'off') return mode;
  return 'both';
}

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

function strategyDisplayName(
  catalog: StrategyDefinition[],
  id?: StrategyId,
): string {
  if (!id) return '—';
  return catalog.find((item) => item.id === id)?.name ?? id.replaceAll('_', ' ');
}

type StrategyLaneStatus = 'off' | 'mt5' | 'telegram' | 'both' | 'addon' | 'addon_paused';

function strategyLaneStatus(
  session: AutoTradeSession | null,
  id: StrategyId,
): StrategyLaneStatus {
  if (!session) return 'off';
  const primary = session.strategyId;
  const watches = session.telegramWatchStrategies ?? [];
  const inWatch = watches.some((row) => row.strategyId === id);
  const tgOn = Boolean(session.telegramAlertsEnabled);
  const mt5On = Boolean(session.enabled);
  if (id === primary) {
    if (mt5On && tgOn) return 'both';
    if (mt5On) return 'mt5';
    if (tgOn) return 'telegram';
    return 'off';
  }
  if (inWatch) {
    const row = watches.find((w) => w.strategyId === id);
    if (row?.alertsEnabled === false) return 'addon_paused';
    return 'addon';
  }
  return 'off';
}

function telegramAlertsSupported(id: StrategyId): boolean {
  return id !== 'AI_MOMENTUM';
}

const LANE_STATUS_LABELS: Record<StrategyLaneStatus, string> = {
  off: 'Not active',
  mt5: 'MT5 only',
  telegram: 'Telegram only',
  both: 'MT5 + Telegram',
  addon: 'Telegram add-on',
  addon_paused: 'Add-on (alerts off)',
};

/** Same priority as the API bot: strategyParams (chart) win over legacy session fields. */
function resolveRiskFields(
  row: Pick<
    AutoTradeSession,
    'strategyParams' | 'stopLossPoints' | 'takeProfitPoints' | 'takeProfit2Points' | 'takeProfit3Points' | 'trailBufferPoints'
  >,
  catalogDefaults?: Record<string, number>,
) {
  const p = row.strategyParams ?? {};
  const takeProfitPoints =
    p.takeProfitPoints ?? catalogDefaults?.takeProfitPoints ?? row.takeProfitPoints ?? 10;
  const takeProfit2Points =
    p.takeProfit2Points ?? catalogDefaults?.takeProfit2Points ?? row.takeProfit2Points ?? takeProfitPoints * 2;
  return {
    stopLossPoints: p.stopLossPoints ?? catalogDefaults?.stopLossPoints ?? row.stopLossPoints ?? 10,
    takeProfitPoints,
    takeProfit2Points,
    takeProfit3Points:
      p.takeProfit3Points ?? catalogDefaults?.takeProfit3Points ?? row.takeProfit3Points ?? 0,
    trailBufferPoints: p.trailBufferPoints ?? catalogDefaults?.trailBufferPoints ?? row.trailBufferPoints ?? 2,
  };
}

function istTodayCalendar(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function defaultTimeframeForStrategy(id: StrategyId): string {
  if (id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP') return '16388';
  if (id === 'GOLD_SCALP_H1') return '16385';
  if (id === 'GOLD_SCALP_M5' || id === 'XAUUSD_MRPC_SCALP') return '5';
  if (id === 'SMC_GOLD_PRO' || id === 'SMC_GOLD_CHALLENGE') return '15';
  if (id === 'MSM_SCALP') return '1';
  if (id === 'BREAKOUT_RETEST_FIB') return '15';
  return '5';
}

/** Same numeric merge as Backtest → Chart “My setup” / catalog defaults. */
function applyBacktestAlignedParams(
  strategyId: StrategyId,
  catalogDefaults: Record<string, number>,
  setters: {
    setParams: (v: Record<string, string>) => void;
    setStopLossPoints: (v: string) => void;
    setTakeProfitPoints: (v: string) => void;
    setTakeProfit2Points: (v: string) => void;
    setTakeProfit3Points: (v: string) => void;
    setTrailBufferPoints: (v: string) => void;
  },
) {
  const numeric = effectiveNumericParamsForStrategy(strategyId, catalogDefaults);
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(numeric)) next[key] = String(value);
  setters.setParams(next);
  setters.setStopLossPoints(String(numeric.stopLossPoints ?? catalogDefaults.stopLossPoints ?? 10));
  setters.setTakeProfitPoints(String(numeric.takeProfitPoints ?? catalogDefaults.takeProfitPoints ?? 10));
  setters.setTakeProfit2Points(
    String(numeric.takeProfit2Points ?? catalogDefaults.takeProfit2Points ?? (numeric.takeProfitPoints ?? 10) * 2),
  );
  setters.setTakeProfit3Points(String(numeric.takeProfit3Points ?? catalogDefaults.takeProfit3Points ?? 0));
  setters.setTrailBufferPoints(String(numeric.trailBufferPoints ?? catalogDefaults.trailBufferPoints ?? 2));
}

export function AutoTradeConsole() {
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [session, setSession] = useState<AutoTradeSession | null>(null);
  const [sessions, setSessions] = useState<AutoTradeSession[]>([]);
  const [busyAccountId, setBusyAccountId] = useState('');
  const [strategyId, setStrategyId] = useState<StrategyId>('GOLD_SCALP');
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [volume, setVolume] = useState('0.01');
  const [timeframe, setTimeframe] = useState('5');
  const [params, setParams] = useState<Record<string, string>>({ movePercent: '0.05' });
  const [stopLossPoints, setStopLossPoints] = useState('5');
  const [takeProfitPoints, setTakeProfitPoints] = useState('10');
  const [takeProfit2Points, setTakeProfit2Points] = useState('20');
  const [takeProfit3Points, setTakeProfit3Points] = useState('0');
  const [trailBufferPoints, setTrailBufferPoints] = useState('2');
  const [enableTargetTrailing, setEnableTargetTrailing] = useState(true);
  const [trailPeakLockPct, setTrailPeakLockPct] = useState('70');
  const [trailMinProfitLockPoints, setTrailMinProfitLockPoints] = useState('0');
  const [enablePyramidLayers, setEnablePyramidLayers] = useState(false);
  const [pyramidMaxLayers, setPyramidMaxLayers] = useState('10');
  const [pyramidStepPoints, setPyramidStepPoints] = useState('3');
  const [takeProfitMoney, setTakeProfitMoney] = useState('0');
  const [enableCapitalGrowthMode, setEnableCapitalGrowthMode] = useState(false);
  const [capitalGrowthMinProfitUsd, setCapitalGrowthMinProfitUsd] = useState('1');
  const [capitalGrowthMaxOpen, setCapitalGrowthMaxOpen] = useState('5');
  const [capitalGrowthBaseLot, setCapitalGrowthBaseLot] = useState('0.01');
  const [capitalGrowthEquityLotTiers, setCapitalGrowthEquityLotTiers] = useState(false);
  const [capitalGrowthContinuousEntry, setCapitalGrowthContinuousEntry] = useState(true);
  const [capitalGrowthAutoFlip, setCapitalGrowthAutoFlip] = useState(true);
  const [dailyProfitPointsTarget, setDailyProfitPointsTarget] = useState('10');
  const [enableProfitProtect, setEnableProfitProtect] = useState(false);
  const [profitProtectMinPoints, setProfitProtectMinPoints] = useState('10');
  const [profitProtectRetracePct, setProfitProtectRetracePct] = useState('50');
  const [profitProtectBookPct, setProfitProtectBookPct] = useState('50');
  const [closeOnOppositeSignal, setCloseOnOppositeSignal] = useState(false);
  const [engineRunMode, setEngineRunMode] = useState<EngineRunMode>('off');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [challengeStartDate, setChallengeStartDate] = useState(() => readChallengeStartDateIst());
  const [challengeTier, setChallengeTier] = useState<ChallengeCapitalTier>(() => readChallengeTier());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const hydratedSessionKeyRef = useRef('');

  const connected = useMemo(
    () => accounts.filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const activeAccountId = accountId || connected[0]?.id || '';
  const selected = catalog.find((item) => item.id === strategyId);
  const runningStrategy = catalog.find((item) => item.id === session?.strategyId);
  const running = Boolean(session?.enabled);
  const alertsLive = Boolean(session?.telegramAlertsEnabled);
  const engineActive = sessionIsActive(session);
  const mt5StrategyId = session?.strategyId;
  const telegramWatches = session?.telegramWatchStrategies ?? [];
  const mt5StrategyLabel = strategyDisplayName(catalog, mt5StrategyId);
  const primaryTelegramOn = Boolean(
    running && alertsLive && session?.strategyId && telegramAlertsSupported(session.strategyId),
  );
  const selectedLaneStatus = strategyLaneStatus(session, strategyId);
  const selectedLaneLabel = LANE_STATUS_LABELS[selectedLaneStatus];
  const strategyDraftMismatch = Boolean(session?.enabled && mt5StrategyId && mt5StrategyId !== strategyId);
  const canActivateTelegramOnly = Boolean(
    session?.enabled && engineRunMode === 'telegram' && telegramAlertsSupported(strategyId),
  );
  const activeRunMode = session ? runModeFromSession(session) : 'off';
  const maxTrades = session?.maxTradesPerDay;
  const tradesToday = session?.executionsToday ?? session?.tradesToday ?? 0;
  const openCount = session?.openPositionCount ?? 0;
  const statusMode = !session ? 'idle' : engineActive ? (session.lastError && running ? 'error' : 'running') : 'stopped';
  const tradeProgress =
    maxTrades != null && maxTrades > 0 ? Math.min(100, (tradesToday / maxTrades) * 100) : 0;
  const execTodayLabel =
    maxTrades != null && maxTrades > 0 ? `${tradesToday} / ${maxTrades}` : String(tradesToday);

  const applySession = useCallback((
    row: AutoTradeSession | null,
    options?: { refreshForm?: boolean; catalogDefaults?: Record<string, number> },
  ) => {
    setSession(row);
    if (!row || options?.refreshForm === false) return;
    setStrategyId(row.strategyId ?? 'AI_MOMENTUM');
    setSymbol(row.symbol);
    setVolume(String(row.volume));
    setAccountId(row.accountId);
    if (row.timeframe) setTimeframe(String(row.timeframe));
    const risk = resolveRiskFields(row, options?.catalogDefaults);
    setStopLossPoints(String(risk.stopLossPoints));
    setTakeProfitPoints(String(risk.takeProfitPoints));
    setTakeProfit2Points(String(risk.takeProfit2Points));
    setTakeProfit3Points(String(risk.takeProfit3Points));
    setTrailBufferPoints(String(risk.trailBufferPoints));
    setEnableTargetTrailing(row.enableTargetTrailing ?? true);
    if (row.trailPeakLockPct !== undefined) setTrailPeakLockPct(String(row.trailPeakLockPct));
    if (row.trailMinProfitLockPoints !== undefined) {
      setTrailMinProfitLockPoints(String(row.trailMinProfitLockPoints));
    }
    setEnablePyramidLayers(row.enablePyramidLayers ?? false);
    setPyramidMaxLayers(String(row.pyramidMaxLayers ?? 10));
    setPyramidStepPoints(String(row.pyramidStepPoints ?? 3));
    if (row.takeProfitMoney !== undefined) setTakeProfitMoney(String(row.takeProfitMoney));
    if (row.enableCapitalGrowthMode !== undefined) setEnableCapitalGrowthMode(row.enableCapitalGrowthMode);
    if (row.capitalGrowthMinProfitUsd !== undefined) setCapitalGrowthMinProfitUsd(String(row.capitalGrowthMinProfitUsd));
    if (row.capitalGrowthMaxOpen !== undefined) setCapitalGrowthMaxOpen(String(row.capitalGrowthMaxOpen));
    if (row.capitalGrowthBaseLot !== undefined) setCapitalGrowthBaseLot(String(row.capitalGrowthBaseLot));
    if (row.capitalGrowthEquityLotTiers !== undefined) setCapitalGrowthEquityLotTiers(row.capitalGrowthEquityLotTiers);
    if (row.capitalGrowthContinuousEntry !== undefined) setCapitalGrowthContinuousEntry(row.capitalGrowthContinuousEntry);
    if (row.capitalGrowthAutoFlip !== undefined) setCapitalGrowthAutoFlip(row.capitalGrowthAutoFlip);
    if (row.dailyProfitPointsTarget !== undefined) setDailyProfitPointsTarget(String(row.dailyProfitPointsTarget));
    if (row.enableProfitProtect !== undefined) setEnableProfitProtect(row.enableProfitProtect);
    if (row.profitProtectMinPoints !== undefined) setProfitProtectMinPoints(String(row.profitProtectMinPoints));
    if (row.profitProtectRetracePct !== undefined) setProfitProtectRetracePct(String(row.profitProtectRetracePct));
    if (row.profitProtectBookPct !== undefined) setProfitProtectBookPct(String(row.profitProtectBookPct));
    if (row.closeOnOppositeSignal !== undefined) setCloseOnOppositeSignal(row.closeOnOppositeSignal);
    setEngineRunMode(runModeFromSession(row));
    setTelegramChatId(row.telegramChatId ?? '');
    if (row.challengePlan?.startDateIst) setChallengeStartDate(row.challengePlan.startDateIst);
    if (row.challengeTier) setChallengeTier(row.challengeTier);
    else if (row.challengePlan?.tier) setChallengeTier(row.challengePlan.tier);
    if (row.strategyParams) {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(row.strategyParams)) next[key] = String(value);
      setParams(next);
    }
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const rows = (await response.json()) as AutoTradeSession[] | { message?: string };
      if (!response.ok || !Array.isArray(rows)) return;
      setSessions(rows);
      const match = rows.find((row) => row.accountId === activeAccountId) ?? rows[0] ?? null;
      setSession(match);
      const hydrateKey = match ? `${match.id}:${match.accountId}` : '';
      if (hydrateKey !== hydratedSessionKeyRef.current) {
        hydratedSessionKeyRef.current = hydrateKey;
        const catalogDefaults = catalog.find((item) => item.id === match?.strategyId)?.defaults;
        applySession(match, { refreshForm: true, catalogDefaults });
      }
      setLastSyncAt(new Date());
    } catch {
      /* polling */
    }
  }, [activeAccountId, applySession, catalog]);

  useEffect(() => {
    void Promise.all([
      fetch('/api/strategies/catalog').then((r) => r.json()),
      fetch('/api/brokers/accounts', { cache: 'no-store' }).then((r) => r.json()),
    ]).then(([catalogRows, accountRows]) => {
      if (Array.isArray(catalogRows)) setCatalog(catalogRows);
      if (Array.isArray(accountRows)) setAccounts(accountRows);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    hydratedSessionKeyRef.current = '';
  }, [activeAccountId]);

  useEffect(() => {
    if (!selected) return;
    if (session?.strategyId === strategyId) return;
    applyBacktestAlignedParams(strategyId, selected.defaults, {
      setParams,
      setStopLossPoints,
      setTakeProfitPoints,
      setTakeProfit2Points,
      setTakeProfit3Points,
      setTrailBufferPoints,
    });
    setTimeframe(defaultTimeframeForStrategy(strategyId));
  }, [strategyId, selected, session?.strategyId]);

  useEffect(() => {
    if (!selected) return;
    const refreshFromStore = () => {
      if (session?.enabled && session.strategyId === strategyId) return;
      applyBacktestAlignedParams(strategyId, selected.defaults, {
        setParams,
        setStopLossPoints,
        setTakeProfitPoints,
        setTakeProfit2Points,
        setTakeProfit3Points,
        setTrailBufferPoints,
      });
    };
    refreshFromStore();
    const unsubChallenge = subscribeChallengePrefs(() => {
      setChallengeTier(readChallengeTier());
      setChallengeStartDate(readChallengeStartDateIst());
    });
    const unsubSetup = subscribeStrategySetup(refreshFromStore);
    return () => {
      unsubChallenge();
      unsubSetup();
    };
  }, [strategyId, selected, session?.enabled, session?.strategyId]);

  useEffect(() => {
    if (session?.strategyId === strategyId) return;
    setEngineRunMode('both');
  }, [strategyId, session?.strategyId]);

  const strategyParamKeys = Object.keys(params).filter(
    (key) => !['stopLossPoints', 'takeProfitPoints', 'takeProfit2Points', 'takeProfit3Points', 'trailBufferPoints'].includes(key),
  );

  useEffect(() => {
    if (!activeAccountId) return;
    void loadSession();
    const intervalMs = engineActive ? 5000 : 15000;
    const timer = setInterval(() => void loadSession(), intervalMs);
    return () => clearInterval(timer);
  }, [activeAccountId, loadSession, engineActive]);

  type DeployOpts = {
    preserveRuntime?: boolean;
    activateTelegramOnly?: boolean;
    growthModeOverride?: boolean;
  };

  async function preserveRuntimePatch(
    extra: Record<string, unknown>,
    busyKey = 'save',
  ) {
    if (!activeAccountId || !session) return;
    setBusy(busyKey);
    setError('');
    try {
      const response = await fetch('/api/auto-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          enabled: Boolean(session.enabled),
          telegramAlertsEnabled: Boolean(session.telegramAlertsEnabled),
          strategyId: session.strategyId,
          symbol: session.symbol,
          volume: session.volume,
          timeframe: session.timeframe ?? 5,
          preserveRuntime: true,
          ...extra,
        }),
      });
      const payload = (await response.json()) as AutoTradeSession & { message?: string | string[] };
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Could not update Telegram alerts.'));
        return;
      }
      setEngineRunMode(runModeFromSession(payload));
      applySession(payload, { refreshForm: false });
    } catch {
      setError('Could not reach the auto-trade API.');
    } finally {
      setBusy('');
    }
  }

  function selectAccountForSetup(targetId: string) {
    setAccountId(targetId);
    const row = sessions.find((s) => s.accountId === targetId) ?? null;
    const catalogDefaults = catalog.find((item) => item.id === row?.strategyId)?.defaults;
    applySession(row, { refreshForm: true, catalogDefaults });
    hydratedSessionKeyRef.current = row ? `${row.id}:${row.accountId}` : '';
  }

  async function quickStartForAccount(targetId: string) {
    const existing = sessions.find((s) => s.accountId === targetId);
    const useForm = targetId === activeAccountId;
    setBusyAccountId(targetId);
    setError('');
    try {
      const response = await fetch('/api/auto-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: targetId,
          enabled: true,
          telegramAlertsEnabled: true,
          strategyId: useForm ? strategyId : existing?.strategyId ?? 'GOLD_SCALP',
          symbol: useForm ? symbol.trim() : existing?.symbol ?? 'XAUUSD',
          volume: useForm ? Number(volume) : existing?.volume ?? 0.01,
          timeframe: useForm ? Number(timeframe) : existing?.timeframe ?? 5,
        }),
      });
      const payload = (await response.json()) as AutoTradeSession & { message?: string | string[] };
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Could not start auto-trade for this account.'));
        return;
      }
      if (targetId !== activeAccountId) setAccountId(targetId);
      await loadSession();
    } catch {
      setError('Could not reach the auto-trade API.');
    } finally {
      setBusyAccountId('');
    }
  }

  async function quickStopForAccount(targetId: string) {
    const existing = sessions.find((s) => s.accountId === targetId);
    if (!existing) return;
    setBusyAccountId(targetId);
    setError('');
    try {
      const response = await fetch('/api/auto-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: targetId,
          enabled: false,
          telegramAlertsEnabled: false,
          strategyId: existing.strategyId,
          symbol: existing.symbol,
          volume: existing.volume,
          timeframe: existing.timeframe ?? 5,
        }),
      });
      const payload = (await response.json()) as AutoTradeSession & { message?: string | string[] };
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Could not stop auto-trade for this account.'));
        return;
      }
      await loadSession();
    } catch {
      setError('Could not reach the auto-trade API.');
    } finally {
      setBusyAccountId('');
    }
  }

  async function deployRunMode(
    mode: EngineRunMode,
    event?: FormEvent,
    busyKey?: string,
    opts?: DeployOpts,
  ) {
    event?.preventDefault();
    if (!activeAccountId) return;
    if (opts?.activateTelegramOnly && !telegramAlertsSupported(strategyId)) {
      setError('AI Momentum is not available for Telegram alerts.');
      return;
    }
    let enabled: boolean;
    let telegramAlertsEnabled: boolean;
    if (opts?.preserveRuntime && session) {
      enabled = Boolean(session.enabled);
      telegramAlertsEnabled = Boolean(session.telegramAlertsEnabled);
    } else if (opts?.activateTelegramOnly && session) {
      enabled = Boolean(session.enabled);
      telegramAlertsEnabled = true;
    } else {
      ({ enabled, telegramAlertsEnabled } = flagsFromRunMode(mode));
    }
    const telegramDraft =
      opts?.activateTelegramOnly || (Boolean(session?.enabled) && strategyId !== session?.strategyId);
    setBusy(busyKey ?? (mode === 'off' ? 'stop' : 'start'));
    setError('');
    setInfo('');
    try {
      const catalogDefaults = selected?.defaults ?? {};
      const numericParams = {
        ...effectiveNumericParamsForStrategy(strategyId, catalogDefaults),
        ...Object.fromEntries(
          Object.entries(params).map(([key, value]) => [key, Number(value)]),
        ),
        stopLossPoints: Number(stopLossPoints),
        takeProfitPoints: Number(takeProfitPoints),
        takeProfit2Points: Number(takeProfit2Points),
        takeProfit3Points: Number(takeProfit3Points),
        trailBufferPoints: Number(trailBufferPoints),
      };
      const growthOn = opts?.growthModeOverride ?? enableCapitalGrowthMode;
      const response = await fetch('/api/auto-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          enabled,
          strategyId,
          symbol: symbol.trim(),
          volume: Number(volume),
          timeframe: Number(timeframe),
          params: numericParams,
          stopLossPoints: Number(stopLossPoints),
          takeProfitPoints: Number(takeProfitPoints),
          takeProfit2Points: Number(takeProfit2Points),
          takeProfit3Points: Number(takeProfit3Points),
          trailBufferPoints: Number(trailBufferPoints),
          enableTargetTrailing: growthOn ? false : enableTargetTrailing,
          trailPeakLockPct: Number(trailPeakLockPct) || 70,
          trailStepTriggerPoints: 0,
          trailStepSlPoints: 0,
          trailMinProfitLockPoints: Number(trailMinProfitLockPoints),
          enablePyramidLayers: growthOn ? false : enablePyramidLayers,
          pyramidMaxLayers: Math.max(1, Math.min(10, Math.floor(Number(pyramidMaxLayers) || 10))),
          pyramidStepPoints: Number(pyramidStepPoints) || 3,
          takeProfitMoney: growthOn
            ? Number(capitalGrowthMinProfitUsd) || Number(takeProfitMoney) || 1
            : enableTargetTrailing ? 0 : Number(takeProfitMoney),
          enableCapitalGrowthMode: growthOn,
          capitalGrowthMinProfitUsd: Number(capitalGrowthMinProfitUsd) || 1,
          capitalGrowthMaxOpen: Math.max(1, Math.min(20, Math.floor(Number(capitalGrowthMaxOpen) || 5))),
          capitalGrowthBaseLot: Number(capitalGrowthBaseLot) || 0.01,
          capitalGrowthEquityLotTiers,
          capitalGrowthContinuousEntry,
          capitalGrowthAutoFlip,
          dailyProfitPointsTarget: Number(dailyProfitPointsTarget),
          enableProfitProtect,
          profitProtectMinPoints: Number(profitProtectMinPoints),
          profitProtectRetracePct: Number(profitProtectRetracePct),
          profitProtectBookPct: Number(profitProtectBookPct),
          closeOnOppositeSignal: enableTargetTrailing ? false : closeOnOppositeSignal,
          telegramAlertsEnabled,
          preserveRuntime: opts?.preserveRuntime,
          activateTelegramOnly: opts?.activateTelegramOnly,
          ...(telegramDraft ? { telegramStrategyId: strategyId } : {}),
          ...(telegramChatId.trim() ? { telegramChatId: telegramChatId.trim() } : {}),
          ...(strategyId === 'SMC_GOLD_CHALLENGE'
            ? { challengeStartDateIst: challengeStartDate, challengeTier }
            : {}),
        }),
      });
      const payload = (await response.json()) as AutoTradeSession & { message?: string | string[] };
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Auto-trade could not be updated.'));
        return;
      }
      setEngineRunMode(runModeFromSession(payload));
      applySession(payload, {
        refreshForm: true,
        catalogDefaults: catalog.find((item) => item.id === payload.strategyId)?.defaults,
      });
      hydratedSessionKeyRef.current = `${payload.id}:${payload.accountId}`;
    } catch {
      setError('Could not reach the auto-trade API.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="auto-trade-page">
      <AutoTradeAccountCards
        accounts={connected}
        catalog={catalog}
        sessions={sessions}
        selectedAccountId={activeAccountId}
        busyAccountId={busyAccountId || (busy ? activeAccountId : '')}
        onSelect={selectAccountForSetup}
        onStart={quickStartForAccount}
        onStop={quickStopForAccount}
      />

      <div className={`auto-trade-status-banner auto-trade-status-${statusMode}`} role="status">
        <div className="auto-trade-status-head">
          <span className="auto-trade-status-dot" aria-hidden />
          <div className="auto-trade-status-titles">
            <strong>
              {statusMode === 'running' && 'Engine running'}
              {statusMode === 'stopped' && 'Engine stopped'}
              {statusMode === 'idle' && 'Not configured'}
              {statusMode === 'error' && 'Needs attention'}
            </strong>
            <p className="auto-trade-status-sub">
              {statusMode === 'running' && (
                <>
                  {session?.symbol ?? symbol}
                  {session?.timeframe ? ` · ${timeframeLabel(session.timeframe)}` : ''}
                  {' · ~45s cycle'}
                </>
              )}
              {statusMode === 'stopped' && 'Save settings does not stop MT5 or Telegram. Use Stop all to halt.'}
              {statusMode === 'idle' && 'Pick account, strategy, and run mode — then Start.'}
              {statusMode === 'error' && (session?.lastError ?? 'See activity log.')}
            </p>
          </div>
          {engineActive && (
            <span className="auto-trade-mode-chip">
              {activeRunMode === 'both' ? 'MT5 + Telegram' : activeRunMode === 'telegram' ? 'Telegram' : activeRunMode === 'trade' ? 'MT5 only' : 'Off'}
            </span>
          )}
        </div>

        {engineActive && session && (running || alertsLive || telegramWatches.length > 0) && (
          <div className="auto-trade-lanes" aria-label="Active strategies">
            <div className="auto-trade-lane auto-trade-lane-primary">
              <div className="auto-trade-lane-top">
                <span className="auto-trade-lane-kind">Primary</span>
                <div className="auto-trade-lane-badges">
                  {running && <span className="auto-trade-badge auto-trade-badge-mt5">MT5</span>}
                  {(primaryTelegramOn || (alertsLive && !running)) && (
                    <span className="auto-trade-badge auto-trade-badge-tg">Telegram</span>
                  )}
                </div>
              </div>
              <strong className="auto-trade-lane-name">{mt5StrategyLabel}</strong>
              <span className="auto-trade-lane-meta">
                {session.symbol}
                {session.timeframe ? ` · ${timeframeLabel(session.timeframe)}` : ''}
              </span>
            </div>
            {telegramWatches.map((row) => (
              <div key={row.strategyId} className="auto-trade-lane auto-trade-lane-addon">
                <div className="auto-trade-lane-top">
                  <span className="auto-trade-lane-kind">Add-on</span>
                  <span className={`auto-trade-badge ${row.alertsEnabled === false ? 'auto-trade-badge-muted' : 'auto-trade-badge-tg'}`}>
                    {row.alertsEnabled === false ? 'Alerts off' : 'Telegram'}
                  </span>
                </div>
                <strong className="auto-trade-lane-name">{strategyDisplayName(catalog, row.strategyId)}</strong>
                <span className="auto-trade-lane-meta">
                  {row.timeframe ? timeframeLabel(row.timeframe) : '—'}
                </span>
                <div className="auto-trade-lane-actions">
                  {row.alertsEnabled === false ? (
                    <button
                      type="button"
                      className="lab-secondary-btn"
                      disabled={!!busy}
                      onClick={() => void preserveRuntimePatch({
                        telegramWatchStrategyId: row.strategyId,
                        telegramWatchAlertsEnabled: true,
                      }, `tg-on-${row.strategyId}`)}
                    >
                      Enable alerts
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="lab-secondary-btn"
                      disabled={!!busy}
                      onClick={() => void preserveRuntimePatch({
                        telegramWatchStrategyId: row.strategyId,
                        telegramWatchAlertsEnabled: false,
                      }, `tg-off-${row.strategyId}`)}
                    >
                      Disable alerts
                    </button>
                  )}
                  <button
                    type="button"
                    className="lab-secondary-btn"
                    disabled={!!busy}
                    onClick={() => void preserveRuntimePatch({ removeTelegramStrategyId: row.strategyId }, `tg-rm-${row.strategyId}`)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="auto-trade-metrics-grid">
          <div className="auto-trade-metric-box">
            <span>Open positions</span>
            <strong className={openCount > 0 ? 'pos' : ''}>{openCount}</strong>
            <small>{session?.symbol ?? symbol}</small>
          </div>
          <div className="auto-trade-metric-box">
            <span>Executions today</span>
            <strong>
              {tradesToday}
              {maxTrades != null && maxTrades > 0 ? (
                <span className="auto-trade-metric-dim"> / {maxTrades}</span>
              ) : null}
            </strong>
            {maxTrades != null && maxTrades > 0 ? (
              <div className="auto-trade-progress" aria-hidden>
                <i style={{ width: `${tradeProgress}%` }} />
              </div>
            ) : null}
          </div>
          <div className="auto-trade-metric-box">
            <span>Last signal</span>
            <strong className={session?.lastSignal === 'BUY' ? 'pos' : session?.lastSignal === 'SELL' ? 'neg' : ''}>
              {session?.lastSignal ?? '—'}
            </strong>
            <small>
              {session?.lastSignalAt ? new Date(session.lastSignalAt).toLocaleTimeString() : '—'}
              {runningStrategy ? ` · ${runningStrategy.name}` : ''}
            </small>
          </div>
          <div className="auto-trade-metric-box">
            <span>Sync</span>
            <strong>{lastSyncAt ? lastSyncAt.toLocaleTimeString() : '—'}</strong>
            <small>{session?.lastRunAt ? `Cycle ${new Date(session.lastRunAt).toLocaleTimeString()}` : 'No cycle yet'}</small>
          </div>
        </div>
      </div>

      {connected.length === 0 && (
        <div className="strategy-top-alert" role="alert">
          <CircleAlert size={16} />
          <div>
            <strong>No MT5 account connected</strong>
            <p>Connect a demo account on Broker accounts before starting AI auto trade.</p>
          </div>
        </div>
      )}

      {strategyDraftMismatch && (
        <div className="strategy-top-alert" role="status">
          <CircleAlert size={16} />
          <div>
            <strong>MT5 auto trade keeps running</strong>
            <p>
              Broker is on <strong>{runningStrategy?.name ?? session?.strategyId}</strong>.
              Form strategy <strong>{selected?.name ?? strategyId}</strong> is for <strong>Telegram alerts</strong> — use
              {' '}<em>Activate Telegram</em> (run mode Telegram only). MT5 does not stop.
            </p>
          </div>
        </div>
      )}

      {info && (
        <div className="strategy-top-alert" role="status">
          <CircleAlert size={16} />
          <div><strong>{info}</strong></div>
        </div>
      )}

      <section className={`section-panel auto-trade-hero ${engineActive ? 'is-running' : ''}`}>
        <div className="auto-trade-hero-grid">
          <div>
            <span className="eyebrow">AI EXECUTION</span>
            <h2 className="auto-trade-hero-title">Auto trade engine</h2>
            <p className="lab-hint">
              Runs your strategy on MT5 every ~45s with broker SL/TP, profit target, and signal-based exits.
            </p>
          </div>
          <div className="auto-trade-hero-status">
            <span className={`auto-status-pill ${engineActive ? 'on' : 'off'}`}>{engineActive ? 'Running' : 'Stopped'}</span>
            {session?.lastSignal && (
              <span className={`strategy-sync-chip ${session.lastSignal === 'BUY' ? '' : session.lastSignal === 'SELL' ? 'sell' : 'muted'}`}>
                {session.lastSignal}
              </span>
            )}
            {session && (
              <span className="strategy-sync-chip muted">Open {openCount} · Exec {execTodayLabel}</span>
            )}
          </div>
        </div>
        {session?.lastError && (
          <p className="broker-alert" role="status"><CircleAlert size={15} />{session.lastError}</p>
        )}
        {activeAccountId && (
          <div className="auto-trade-open-positions">
            <OpenPositionsPanel accountId={activeAccountId} compact />
          </div>
        )}
        {session && (
          <div className="auto-trade-live-stats auto-trade-live-stats-4">
            <div><span>Bid / Ask</span><strong>{session.lastBid ?? '—'} / {session.lastAsk ?? '—'}</strong></div>
            <div><span>Symbol</span><strong>{session.symbol}</strong></div>
            <div><span>Last ticket</span><strong>{session.lastOrderTicket ?? '—'}</strong></div>
            <div><span>Last cycle</span><strong>{session.lastRunAt ? new Date(session.lastRunAt).toLocaleTimeString() : '—'}</strong></div>
          </div>
        )}
      </section>

      <div className="auto-trade-workspace">
        <section className="section-panel strategy-config-panel">
          <div className="panel-heading strategy-panel-head">
            <div>
              <span className="eyebrow">DEPLOYMENT</span>
              <h2>Trade settings</h2>
            </div>
            <Link className="lab-secondary-btn auto-trade-chart-link" href="/strategies">
              <ExternalLink size={14} /> Open strategy chart
            </Link>
          </div>

          <form
            className="strategy-form"
            onSubmit={(e) => {
              e.preventDefault();
              const startMode = effectiveStartMode(engineRunMode);
              if (
                startMode === 'both'
                && session?.enabled
                && session.telegramAlertsEnabled
                && session.strategyId === strategyId
                && !telegramWatches.some((row) => row.strategyId === strategyId)
              ) {
                setInfo('This strategy is already running (MT5 + Telegram).');
                return;
              }
              if (startMode === 'telegram' && session?.enabled) {
                if (!telegramAlertsSupported(strategyId)) {
                  setError('AI Momentum is not available for Telegram alerts.');
                  return;
                }
                void deployRunMode('telegram', e, 'start', { activateTelegramOnly: true });
                return;
              }
              void deployRunMode(startMode, e);
            }}
          >
            <div className="lab-section">
              <h3 className="lab-section-title"><Sparkles size={14} /> Run mode</h3>
              <p className="lab-strategy-desc">
                <strong>MT5 + Telegram</strong> keeps running until you press Stop all.
                Pick another strategy + <strong>Telegram only</strong> + <strong>Activate Telegram</strong> to <strong>add</strong> alerts (primary MT5 + TG stays on).
                <strong>Save settings</strong> never turns the engine off.
              </p>
              <div className="broker-form-grid strategy-form-grid">
                <label>
                  Engine run mode
                  <select
                    value={engineRunMode}
                    onChange={(e) => setEngineRunMode(e.target.value as EngineRunMode)}
                  >
                    <option value="both">{RUN_MODE_LABELS.both}</option>
                    <option value="telegram">{RUN_MODE_LABELS.telegram}</option>
                    <option value="trade">{RUN_MODE_LABELS.trade}</option>
                    <option value="off">{RUN_MODE_LABELS.off}</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Zap size={14} /> Market &amp; account</h3>
              <div className="broker-form-grid strategy-form-grid">
                <label>
                  Strategy
                  <select value={strategyId} onChange={(e) => {
                    const nextId = e.target.value as StrategyId;
                    setStrategyId(nextId);
                    if (nextId === 'GOLD_SCALP_M5') setTimeframe('5');
                    if (nextId === 'XAUUSD_MRPC_SCALP') {
                      setEnableCapitalGrowthMode(true);
                      setEnableTargetTrailing(false);
                      setCapitalGrowthMinProfitUsd('1');
                      setTakeProfitMoney('1');
                    }
                  }}>
                    {catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  <span className={`auto-trade-form-lane auto-trade-form-lane-${selectedLaneStatus}`}>
                    Status: {selectedLaneLabel}
                  </span>
                </label>
                <label>
                  Timeframe
                  <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
                    {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Broker account
                  <select value={activeAccountId} onChange={(e) => setAccountId(e.target.value)} disabled={connected.length === 0}>
                    {connected.map((account) => (
                      <option key={account.id} value={account.id}>{brokerAccountLabel(account)}</option>
                    ))}
                  </select>
                </label>
                <label>Symbol<input value={symbol} onChange={(e) => setSymbol(e.target.value)} required maxLength={32} /></label>
                <label>
                  Volume (lots; pyramid base)
                  <input
                    value={volume}
                    onChange={(e) => setVolume(e.target.value)}
                    inputMode="decimal"
                    required
                    disabled={enableCapitalGrowthMode}
                    title={enableCapitalGrowthMode ? 'Growth mode sets lot each cycle from account equity.' : undefined}
                  />
                </label>
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title">Capital growth mode</h3>
              <p className="lab-strategy-desc">
                Small frequent profits, several parallel legs — tuned for <strong>MRPC Scalp</strong>. Save after changes.
                Trail / pyramid are off in growth; each leg closes near <strong>min $ profit</strong>.
              </p>
                {session?.enableCapitalGrowthMode && session?.capitalGrowthPlan && (
                  <p className="lab-strategy-desc">
                    <strong>Applied on server</strong>
                    {' · '}min $<strong>{session.capitalGrowthMinProfitUsd ?? 1}</strong>
                    {' · '}Live equity <strong>${session.capitalGrowthPlan.equityUsd?.toFixed(2) ?? '—'}</strong>
                    {' · '}lot <strong>{session.capitalGrowthPlan.lotSize}</strong>
                    {' · '}open <strong>{openCount}</strong> / <strong>{session.capitalGrowthMaxOpen ?? 5}</strong>
                    {' · '}$ exit at <strong>${session.takeProfitMoney ?? 1}</strong> (trail off)
                  </p>
                )}
                {enableCapitalGrowthMode !== Boolean(session?.enableCapitalGrowthMode) && (
                  <p className="broker-alert" role="status">
                    Growth settings changed — click <strong>Save settings</strong> (or Start) to apply on the bot.
                  </p>
                )}
                <div className="lab-toggle-stack">
                  <label className="lab-toggle">
                    <input
                      type="checkbox"
                      checked={enableCapitalGrowthMode}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setEnableCapitalGrowthMode(on);
                        if (on) {
                          setEnableTargetTrailing(false);
                          setEnablePyramidLayers(false);
                          setTakeProfitMoney(capitalGrowthMinProfitUsd || '1');
                        }
                        if (session?.enabled) {
                          void deployRunMode(engineRunMode, undefined, 'save', {
                            preserveRuntime: true,
                            growthModeOverride: on,
                          });
                        }
                      }}
                    />
                    <span>Enable capital growth mode on this session</span>
                  </label>
                </div>
                <div className="broker-form-grid strategy-form-grid">
                  <label>
                    Min profit / trade ($)
                    <input
                      value={capitalGrowthMinProfitUsd}
                      onBlur={() => {
                        if (enableCapitalGrowthMode && session?.enabled) {
                          void deployRunMode(engineRunMode, undefined, 'save', { preserveRuntime: true });
                        }
                      }}
                      onChange={(e) => {
                        setCapitalGrowthMinProfitUsd(e.target.value);
                        if (enableCapitalGrowthMode) setTakeProfitMoney(e.target.value);
                      }}
                      inputMode="decimal"
                      disabled={!enableCapitalGrowthMode}
                    />
                  </label>
                  <label>
                    Max parallel entries
                    <input
                      value={capitalGrowthMaxOpen}
                      onBlur={() => {
                        if (enableCapitalGrowthMode && session?.enabled) {
                          void deployRunMode(engineRunMode, undefined, 'save', { preserveRuntime: true });
                        }
                      }}
                      onChange={(e) => setCapitalGrowthMaxOpen(e.target.value)}
                      inputMode="numeric"
                      min={1}
                      max={20}
                      disabled={!enableCapitalGrowthMode}
                    />
                  </label>
                  <label>
                    Base lot (before equity tiers)
                    <input
                      value={capitalGrowthBaseLot}
                      onChange={(e) => setCapitalGrowthBaseLot(e.target.value)}
                      inputMode="decimal"
                      disabled={!enableCapitalGrowthMode}
                    />
                  </label>
                </div>
                <div className="lab-toggle-stack">
                  <label className="lab-toggle">
                    <input
                      type="checkbox"
                      checked={capitalGrowthEquityLotTiers}
                      onChange={(e) => setCapitalGrowthEquityLotTiers(e.target.checked)}
                      disabled={!enableCapitalGrowthMode}
                    />
                    <span>Scale lot from broker equity (off = fixed base lot only)</span>
                  </label>
                  <label className="lab-toggle">
                    <input
                      type="checkbox"
                      checked={capitalGrowthContinuousEntry}
                      onChange={(e) => {
                        setCapitalGrowthContinuousEntry(e.target.checked);
                        if (session?.enabled) {
                          void deployRunMode(engineRunMode, undefined, 'save', { preserveRuntime: true });
                        }
                      }}
                      disabled={!enableCapitalGrowthMode}
                    />
                    <span>Continuous entries (~12s scan + M5 robot when a slot is empty)</span>
                  </label>
                  <label className="lab-toggle">
                    <input
                      type="checkbox"
                      checked={capitalGrowthAutoFlip}
                      onChange={(e) => setCapitalGrowthAutoFlip(e.target.checked)}
                      disabled={!enableCapitalGrowthMode}
                    />
                    <span>Auto close opposite: live M5 विरुद्धचे legs ~18s नंतर बंद (आडवे राहू शकतात)</span>
                  </label>
                </div>
                <div className="lab-growth-help">
                  <h4>सेटिंग्स म्हणजे काय? / What each setting does</h4>
                  <ul>
                    <li>
                      <strong>Enable growth</strong> — Several small trades; SL on broker, $ target from floating profit (no point trail).
                    </li>
                    <li>
                      <strong>Min profit / trade ($)</strong> — Close that leg when floating profit reaches this (e.g. $1).
                    </li>
                    <li>
                      <strong>Max parallel entries</strong> — BUY + SELL मिळून total (e.g. 5 legs); दोन्ही दिशा परवान.
                    </li>
                    <li>
                      <strong>Base lot</strong> — Size per new leg (0.03 = your screenshot); Volume field is ignored while growth is on.
                    </li>
                    <li>
                      <strong>Equity tiers</strong> — On = lot steps up with balance (challenge table); Off = always base lot.
                    </li>
                    <li>
                      <strong>Continuous entries</strong> — Fills empty slots fast; robot uses <strong>live M5</strong> (forming candle).
                    </li>
                    <li>
                      <strong>Auto flip</strong> — All legs closed if chart flips opposite ~18s; then bot can enter the new side.
                    </li>
                    <li>
                      <strong>Live M5</strong> — Used for growth robot refills and auto-flip; full-scan BUY/SELL is <em>not</em> blocked vs live M5.
                    </li>
                  </ul>
                </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Zap size={14} /> Strategy notes</h3>
              {strategyId === 'SMC_GOLD_CHALLENGE' && (
                <>
                  <p className="lab-strategy-desc">
                    XAUUSD Smart Money + capital challenge plan (3 tiers): SMC signals, 100-pip SL, IST daily target & lots.
                  </p>
                  <ChallengePlanPanel
                    variant="full"
                    live={
                      session?.challengePlan
                        ? ({
                            ...session.challengePlan,
                            tier: session.challengePlan.tier ?? challengeTier,
                          } satisfies ChallengeLiveSnapshot)
                        : null
                    }
                    onTierChange={(tier) => {
                      setChallengeTier(tier);
                      writeChallengePrefs({ tier });
                    }}
                    onStartDateChange={(date) => {
                      setChallengeStartDate(date);
                      writeChallengePrefs({ startDateIst: date });
                    }}
                  />
                </>
              )}
              {strategyId === 'SMC_GOLD_PRO' && (
                <p className="lab-strategy-desc">SMC Gold trades the 15-minute chart. A confirmed Buy or Sell is sent to MT5 with SL 10 points, TP1 15 points, and TP2 20 points.</p>
              )}
              {strategyId === 'EMA_200_CROSS' && (
                <p className="lab-strategy-desc">Watches M5 and M15 together. EMA 20 crossing EMA 50 opens the trade. Stop is 10 points. TP1–TP3 split the path from entry to EMA 200; the broker target is TP3 (EMA 200).</p>
              )}
              {strategyId === 'GOLD_SCALP' && (
                <p className="lab-strategy-desc">H4 entry chart: red close → buy at next H4 open; green close → sell. TP1 = 50% of the signal H4 (mid). SL = last H1 inside that H4 ± buffer; if risk is wider than Max SL (default 10 points), the stop is capped at 10 points from entry (same idea as EMA cross).</p>
              )}
              {strategyId === 'GOLD_SCALP_H1' && (
                <p className="lab-strategy-desc">H1 entry chart: red close → sell at next H1 open; green close → buy. TP1 = 50% of the signal H1 (mid). SL = last M15 inside that H1 ± buffer; if risk is wider than Max SL (default 10 points), the stop is capped at 10 points from entry.</p>
              )}
              {strategyId === 'GOLD_SCALP_M5' && (
                <p className="lab-strategy-desc">M5 entry chart: red close → sell at next M5 open; green close → buy. Live can enter during the forming candle. TP1 = signal M5 midpoint; SL = last M1 wick inside that M5 ± buffer, capped at 10 points by default.</p>
              )}
              {strategyId === 'GOLD_SCALP_SWEEP' && (
                <p className="lab-strategy-desc">
                  H4 entry chart (sweep + reclaim): buy when signal H4 sweeps the prior lookback low and closes back above it; sell on high sweep + close below. Entry at next H4 open. Same H1 SL (10 pt cap) and mid-ladder TPs as Gold Scalping. Tune sweepLookback and minSweepPoints on Strategies.
                </p>
              )}
              {strategyId === 'LIQUIDITY_SWEEP' && (
                <p className="lab-strategy-desc">Pick M15 or H1. MT5 gets sweep-based SL and strategy TP2 (15 pts on M15, 40 pts on H1).</p>
              )}
              {strategyId === 'SIDEWAYS_BREAKOUT' && (
                <p className="lab-strategy-desc">M5. Range buys and sells while ADX is below 20, then breakout retests. Fixed stop 10 points, target 20 points. Maximum 5 trades per day.</p>
              )}
              {strategyId === 'SIDEWAYS_BREAKOUT_V2' && (
                <p className="lab-strategy-desc">M5. Same range and breakout entries. The stop is placed beyond the zone with a 0.10 ATR buffer, kept between 1 and 20 points, and the target is twice that risk.</p>
              )}
              {strategyId === 'SIDEWAYS_BREAKOUT_V3' && (
                <p className="lab-strategy-desc">M5. Same range and breakout entries. The stop is the signal candle ATR times 2, kept between 1 and 30 points, and the target is twice that risk.</p>
              )}
              {strategyId === 'SILVER_BULLET' && (
                <p className="lab-strategy-desc">M5 or M1. Looks for entries only from 6:30pm to 7:30pm IST. A sweep of the Asia/London high or low, a fast reversal, and a fair value gap retest. Stop is beyond the sweep and the target is twice the risk.</p>
              )}
              {strategyId === 'VOLATILITY_BREAKOUT' && (
                <p className="lab-strategy-desc">M5 or M15. Enters when a candle closes outside the 20-candle Donchian channel and ATR is rising. The order stop is 1.5 ATR and the target is 2R. The chart backtest trails the stop 2 ATR behind price.</p>
              )}
              {strategyId === 'BREAKOUT_RETEST_FIB' && (
                <p className="lab-strategy-desc">
                  M15. Breakout of the prior 20-candle range, then retest entry. Fibonacci targets 38.2% / 61.8% / 100% of the breakout swing. Fixed stop 10 points.
                </p>
              )}
              {strategyId === 'XAUUSD_MRPC_SCALP' && (
                <p className="lab-strategy-desc">
                  M5 live scalp: full SMC scan (H1/H4 + structure) or growth robot on <strong>live M5</strong> forming candle. Orders only when direction matches live M5; growth uses parallel same-side legs and optional auto-flip.
                </p>
              )}
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Shield size={14} /> Risk &amp; target</h3>
              <p className="lab-strategy-desc">
                Signals and levels use the same parameters as{' '}
                <Link href="/backtest">Backtest</Link> and{' '}
                <Link href="/strategies">Strategies</Link> (My setup or catalog defaults). Change them on Strategies, then start or update the robot.
              </p>
              <p className="lab-strategy-desc">
                {strategyId === 'SMC_GOLD_PRO' || strategyId === 'SMC_GOLD_CHALLENGE'
                  ? 'Gold price distance: stop 10 points max, TP1 15 points, TP2 20 points. Trailing: SL to TP1, then buffer trail after TP2.'
                  : strategyId === 'GOLD_SCALP' || strategyId === 'GOLD_SCALP_SWEEP'
                    ? 'SL = H1 structural stop; wider than 10 pts is capped at 10, tighter stop is kept. TP1–TP3 = 0 uses mid-ladder TPs from the signal H4.'
                  : strategyId === 'GOLD_SCALP_H1'
                    ? 'SL = M15 structural stop inside signal H1; wider than 10 pts is capped at 10. TP1–TP3 = 0 uses mid-ladder TPs from the signal H1.'
                  : strategyId === 'GOLD_SCALP_M5'
                    ? 'SL = M1 structural stop inside signal M5; wider than 10 pts is capped at 10. TP1–TP3 = 0 uses mid-ladder TPs from the signal M5.'
                  : strategyId === 'EMA_200_CROSS'
                    ? 'Stop is up to 10 points (tighter if strategy is closer). TP1–TP3 (entry → EMA 200) stay in the session DB only. Price at TP1 → SL to TP1; TP2 → SL to TP2; TP3 → SL to TP3; past TP3 the trail buffer trails SL.'
                    : strategyId === 'LIQUIDITY_SWEEP'
                      ? 'SL and TP come from the sweep on the timeframe you picked — not from the point fields below.'
                      : strategyId === 'SIDEWAYS_BREAKOUT_V2'
                        ? 'Stop and target come from the zone. Range stops sit beyond the range by the ATR buffer. Breakout stops sit beyond the retest wick or the breakout level. Distance is kept between 1 and 20 points, and the target is twice the risk.'
                        : strategyId === 'SIDEWAYS_BREAKOUT_V3'
                          ? 'Stop is the ATR at the signal candle times the multiplier (default 2), kept between 1 and 30 points. The target is twice that risk.'
                          : strategyId === 'SILVER_BULLET'
                            ? 'Stop sits beyond the swept high or low. The target is twice that distance. The point fields below are not used.'
                            : strategyId === 'VOLATILITY_BREAKOUT'
                              ? 'The order uses a 1.5 ATR stop and a 2R target. The chart and backtest then trail the stop 2 ATR behind price.'
                              : strategyId === 'BREAKOUT_RETEST_FIB'
                                ? 'Stop is 10 points from entry. TP1–TP3 are Fibonacci levels (38.2% / 61.8% / 100%) of the breakout swing — not the point fields below.'
                                : 'All strategies: wider structural SL is capped at Max SL (pts) from entry; tighter strategy stops are kept. Peak lock % matches backtest ladder / live trailing. TP1–TP3: 0 = strategy default; above 0 = points from entry.'}
              </p>
              <div className="broker-form-grid strategy-form-grid">
                {strategyId !== 'LIQUIDITY_SWEEP' && strategyId !== 'SIDEWAYS_BREAKOUT_V2' && strategyId !== 'SIDEWAYS_BREAKOUT_V3' && strategyId !== 'SILVER_BULLET' && strategyId !== 'VOLATILITY_BREAKOUT' && strategyId !== 'BREAKOUT_RETEST_FIB' && (
                  <>
                    <label>Max SL (pts)<input value={stopLossPoints} onChange={(e) => setStopLossPoints(e.target.value)} inputMode="decimal" required /></label>
                    <label>Target 1 (pts, 0=strategy)<input value={takeProfitPoints} onChange={(e) => setTakeProfitPoints(e.target.value)} inputMode="decimal" required /></label>
                    <label>Target 2 (pts, 0=strategy)<input value={takeProfit2Points} onChange={(e) => setTakeProfit2Points(e.target.value)} inputMode="decimal" required /></label>
                    <label>Target 3 (pts, 0=strategy)<input value={takeProfit3Points} onChange={(e) => setTakeProfit3Points(e.target.value)} inputMode="decimal" required /></label>
                    <label>Trail buffer (pts)<input value={trailBufferPoints} onChange={(e) => setTrailBufferPoints(e.target.value)} inputMode="decimal" required /></label>
                  </>
                )}
                <label className="lab-toggle">
                  <input
                    type="checkbox"
                    name="enableTargetTrailing"
                    checked={enableTargetTrailing}
                    onChange={(e) => setEnableTargetTrailing(e.target.checked)}
                  />
                  <span>Backtest exits — SL trails wick high by lock % only</span>
                </label>
                <label>
                  Wick high — lock % of peak move
                  <input
                    value={trailPeakLockPct}
                    onChange={(e) => setTrailPeakLockPct(e.target.value)}
                    inputMode="numeric"
                    min={1}
                    max={99}
                    disabled={!enableTargetTrailing}
                    title="Tracks session wick high; SL locks this % of entry→peak profit (e.g. 70)."
                  />
                </label>
                <label>
                  Min book (pts, 0 = off)
                  <input
                    value={trailMinProfitLockPoints}
                    onChange={(e) => setTrailMinProfitLockPoints(e.target.value)}
                    inputMode="decimal"
                    disabled={!enableTargetTrailing}
                    title="0 = wick % only. 1+ = % trail AND at least this many pts booked once wick high reaches that (tighter SL wins)."
                  />
                </label>
                <label className="lab-toggle">
                  <input type="checkbox" checked={enablePyramidLayers} onChange={(e) => setEnablePyramidLayers(e.target.checked)} />
                  <span>
                    Pyramid L1–L{pyramidMaxLayers} · L1 uses Volume above; each add-on decreases by broker lot step to its minimum · L1 strategy SL · add-ons use tight 3 pt SL · shared TP1–3
                  </span>
                </label>
                <label>
                  Maximum pyramid layers (including first entry)
                  <input
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    value={pyramidMaxLayers}
                    onChange={(e) => setPyramidMaxLayers(e.target.value)}
                    disabled={!enablePyramidLayers}
                  />
                </label>
                <label>
                  Pyramid — add next layer after (pts)
                  <input
                    value={pyramidStepPoints}
                    onChange={(e) => setPyramidStepPoints(e.target.value)}
                    inputMode="decimal"
                    disabled={!enablePyramidLayers}
                    title="Each new layer when price moves this many pts in favor from the last layer entry (e.g. 3)."
                  />
                </label>
                <p className="lab-strategy-desc">
                  With <strong>Backtest exits</strong> on, partial profit protect is off — only the trailed stop closes the trade (same as backtest ALL).
                  {session?.realizedPointsToday !== undefined ? (
                    <> Closed points today (IST): <strong>{session.realizedPointsToday}</strong></>
                  ) : null}
                </p>
                <label className="lab-toggle">
                  <input type="checkbox" checked={enableProfitProtect} onChange={(e) => setEnableProfitProtect(e.target.checked)} disabled={enableTargetTrailing} />
                  <span>Retrace partial close (only when Backtest exits is off)</span>
                </label>
                <label>
                  Profit protect min (pts)
                  <input value={profitProtectMinPoints} onChange={(e) => setProfitProtectMinPoints(e.target.value)} inputMode="decimal" disabled={!enableProfitProtect} />
                </label>
                <label>
                  Retrace % (peak → book trigger)
                  <input
                    value={profitProtectRetracePct}
                    onChange={(e) => setProfitProtectRetracePct(e.target.value)}
                    inputMode="numeric"
                    min={1}
                    max={99}
                    disabled={!enableProfitProtect}
                    title="How much of the peak move must give back before booking (default 50 = halfway from peak to entry)"
                  />
                </label>
                <label>
                  Book % (lots to close)
                  <input
                    value={profitProtectBookPct}
                    onChange={(e) => setProfitProtectBookPct(e.target.value)}
                    inputMode="numeric"
                    min={1}
                    max={99}
                    disabled={!enableProfitProtect}
                    title="Percent of open volume to close at market on each profit-protect hit"
                  />
                </label>
                <label>
                  Daily closed pts cap (0 = off)
                  <input value={dailyProfitPointsTarget} onChange={(e) => setDailyProfitPointsTarget(e.target.value)} inputMode="decimal" />
                </label>
                {!enableTargetTrailing && (
                  <>
                    <label>Early exit profit ($)<input value={takeProfitMoney} onChange={(e) => setTakeProfitMoney(e.target.value)} inputMode="decimal" placeholder="0 = off" /></label>
                    <label className="lab-toggle">
                      <input type="checkbox" checked={closeOnOppositeSignal} onChange={(e) => setCloseOnOppositeSignal(e.target.checked)} />
                      <span>Close on opposite signal</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            <div className="lab-section">
                <h3 className="lab-section-title"><Radio size={14} /> Telegram alerts</h3>
                <p className="lab-strategy-desc">
                  Turn Telegram on via <strong>Run mode</strong> above (Telegram only or MT5 + Telegram).
                  Use <strong>Disable alerts</strong> on add-on lanes (or the toggle below) without stopping MT5.
                  TP1–TP3 and SL replies thread under each alert. <strong>Daily report image</strong> every day at <strong>12:00 AM IST</strong> (backtest-style summary; P&L at <strong>0.01 lots</strong>, not session volume).
                  Server needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in API .env.
                  Test in Telegram: <strong>/help</strong>, <strong>/test_buy</strong>, <strong>/report</strong>, <strong>/report_yesterday</strong>, <strong>/cycle</strong>.
                </p>
                {session?.enabled && (
                  <label className="lab-toggle">
                    <input
                      type="checkbox"
                      checked={Boolean(session.telegramAlertsEnabled)}
                      disabled={!!busy || !session}
                      onChange={(e) => void preserveRuntimePatch(
                        { telegramAlertsEnabled: e.target.checked },
                        'tg-primary',
                      )}
                    />
                    <span>Telegram alerts for primary strategy (MT5 keeps running)</span>
                  </label>
                )}
                {!session?.telegramConfigured && session !== null && (
                  <p className="broker-alert" role="status">
                    <CircleAlert size={15} />
                    Telegram is not configured on the server — add bot token and chat ID to the API .env.
                  </p>
                )}
                <div className="broker-form-grid strategy-form-grid">
                  <label>
                    Chat ID override (optional)
                    <input
                      value={telegramChatId}
                      onChange={(e) => setTelegramChatId(e.target.value)}
                      placeholder="Uses server default if empty"
                      autoComplete="off"
                    />
                  </label>
                </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Target size={14} /> Strategy parameters</h3>
              {selected && <p className="lab-strategy-desc">{selected.description}</p>}
              <div className="broker-form-grid strategy-form-grid">
                {strategyParamKeys.map((key) => (
                  <label key={key}>
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                    <input value={params[key]} onChange={(e) => setParams((c) => ({ ...c, [key]: e.target.value }))} inputMode="decimal" required />
                  </label>
                ))}
              </div>
            </div>

            {error && <p className="broker-alert" role="alert"><CircleAlert size={15} />{error}</p>}

            <div className="manual-trade-actions strategy-deploy-actions">
              {canActivateTelegramOnly ? (
                <button
                  type="button"
                  className="submit-button trade-buy"
                  disabled={!!busy || !activeAccountId}
                  onClick={(e) => void deployRunMode('telegram', e, 'telegram', { activateTelegramOnly: true })}
                >
                  {busy === 'telegram' ? <LoaderCircle size={15} className="spin" /> : <Play size={15} />}
                  {' '}Activate Telegram
                </button>
              ) : (
                <button
                  type="submit"
                  className="submit-button trade-buy"
                  disabled={!!busy || engineActive || !activeAccountId}
                >
                  {busy === 'start' ? <LoaderCircle size={15} className="spin" /> : <Play size={15} />}
                  {(() => {
                    const startMode = effectiveStartMode(engineRunMode);
                    if (startMode === 'both') return ' Start MT5 + Telegram';
                    if (startMode === 'telegram') return ' Start Telegram';
                    return ' Start MT5';
                  })()}
                </button>
              )}
              <button
                type="button"
                className="lab-secondary-btn"
                disabled={!!busy || !activeAccountId}
                onClick={(e) => void deployRunMode(engineRunMode, e, 'save', { preserveRuntime: true })}
              >
                {busy === 'save' ? <LoaderCircle size={15} className="spin" /> : null} Save settings
              </button>
              <button
                type="button"
                className="submit-button trade-sell"
                disabled={!!busy || !engineActive}
                onClick={() => void deployRunMode('off')}
              >
                {busy === 'stop' ? <LoaderCircle size={15} className="spin" /> : <Pause size={15} />} Stop all
              </button>
            </div>
          </form>
        </section>

        <aside className="strategy-side-stack">
          <section className="section-panel auto-trade-log-panel">
            <div className="panel-heading strategy-panel-head">
              <div>
                <span className="eyebrow">ACTIVITY</span>
                <h2>Engine log</h2>
              </div>
              <button type="button" className="lab-secondary-btn" onClick={() => void loadSession()}>
                Refresh
              </button>
            </div>
            {(session?.activityLog?.length ?? 0) === 0 ? (
              <div className="strategy-results-empty">
                <Radio size={22} />
                <strong>No log entries yet</strong>
                <p>Start auto trade — opens, closes, errors, and daily trade count appear here.</p>
              </div>
            ) : (
              <ul className="auto-trade-log-list">
                {session!.activityLog!.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className={`auto-trade-log-item kind-${entry.kind.toLowerCase()}`}>
                    <span className="auto-trade-log-time">{new Date(entry.at).toLocaleString()}</span>
                    <span className="auto-trade-log-kind">{entry.kind}</span>
                    <span className="auto-trade-log-msg">{entry.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <BrokerTradeHistoryPanel pageSize={50} />

          <section className="section-panel auto-trade-info-panel">
            <div className="panel-heading strategy-panel-head">
              <div><span className="eyebrow">HOW IT WORKS</span><h2>Execution rules</h2></div>
              <span className="secure-note"><Sparkles size={14} /> MT5 only</span>
            </div>
            <ul className="auto-trade-rules">
              <li>Cooldown between entries: MRPC growth = immediate re-entry after close; MRPC otherwise ~15s; other scalps ~30s; default 3 min.</li>
              <li>Max 20 auto trades per day per account.</li>
              <li>Every entry sends broker <b>SL</b> and <b>TP</b> from point distance.</li>
              <li>Closes early if floating profit ≥ $ target or strategy flips signal.</li>
            </ul>
            <p className="lab-hint">
              Chart, backtest, and indicators live on <Link href="/strategies">Strategies</Link> ({timeframeLabel(timeframe)} · {symbol.trim()}).
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
