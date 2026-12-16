'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleAlert,
  ExternalLink,
  Info,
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
import { strategyParamHelp } from '@/lib/strategy-param-help';
import { normalizeSavedTimeframe, TRADING_TIMEFRAME_OPTIONS, timeframeLabel } from '@/lib/trading-timeframes';
import {
  deployShowTelegramSection,
  deployUsesCapitalGrowth,
  deployUsesChallengePlan,
  deployUsesPointRisk,
  deployUsesPyramidAndTrail,
} from '@/lib/auto-trade-deploy-fields';
import {
  buildCandlestickConfigUpsertBody,
  chartMinutesToCandlestickTf,
  isCandlestickCatalogEntry,
} from '@/lib/candlestick-strategies';
import {
  autoTradeSessionToProfitProtectUi,
  profitProtectPresetToAutoTradeSession,
} from '@/lib/backtest-profit-protection';
import { ProfitProtectionConfigPanel } from '@/components/profit-protection-config-panel';
import { type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import {
  EMPTY_LOSS_GUARD_FORM,
  EMPTY_PROFIT_PROTECT_FORM,
  lossGuardFromForm,
  lossGuardToForm,
  type LossGuardForm,
  type ProfitProtectForm,
} from '@/lib/profit-protect-types';
import { LossGuardFields } from '@/components/loss-guard-fields';
import { InfoTip } from '@/components/info-tip';
import { SymbolInput } from './symbol-input';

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
  | 'PDH_PDL_FVG_FIB'
  | 'PDH_PDL_BREAKOUT_FVG'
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
type StrategyDefinition = {
  id: string;
  name: string;
  description: string;
  defaults: Record<string, number>;
  engine?: string;
};
type AutoTradeLogEntry = { at: string; kind: string; message: string };
type AutoTradeSession = {
  id: string;
  accountId: string;
  enabled: boolean;
  symbol: string;
  volume: number;
  strategyId: StrategyId;
  telegramStrategyId?: StrategyId;
  telegramWatchStrategies?: Array<{
    strategyId: StrategyId;
    timeframe?: number;
    alertsEnabled?: boolean;
    alertsSentToday?: number;
    alertsToday?: AutoTradeSession['telegramAlertsToday'];
    lastSignal?: 'BUY' | 'SELL' | 'HOLD';
  }>;
  telegramAlertsSentToday?: number;
  telegramAlertsToday?: Array<{
    strategyId: StrategyId;
    symbol: string;
    side: 'BUY' | 'SELL';
    entry: number;
    stopLoss: number;
    tp1: number;
    timeIst: string;
    key: string;
    exit: 'OPEN' | 'TP1' | 'TP2' | 'TP3' | 'SL';
    messageId?: number;
  }>;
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
  profitProtectMinRiskPct?: number;
  profitProtectRetracePct?: number;
  profitProtectBookPct?: number;
  profitProtectFullCloseRetracePct?: number;
  profitProtectReEntryEnabled?: boolean;
  profitProtectReEntrySlPoints?: number;
  profitProtectMaxCycles?: number;
  lossGuardEnabled?: boolean;
  lossGuardBufferPips?: number;
  lossGuardBufferMode?: 'pips' | 'usd';
  lossGuardBufferUsd?: number;
  lossGuardReEntryDelaySec?: number;
  lossGuardAiReentry?: boolean;
  lossGuardAiSlPoints?: number;
  lossGuardAiMinScore?: number;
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
  telegramDefaultChatId?: string;
  telegramDeliveryChatId?: string;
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
  id: string,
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

function telegramAlertsSupported(id: string): boolean {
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

function defaultTimeframeForStrategy(id: string): string {
  if (id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP') return '16388';
  if (id === 'GOLD_SCALP_H1') return '16385';
  if (id === 'GOLD_SCALP_M5' || id === 'XAUUSD_MRPC_SCALP') return '5';
  if (id === 'XAUUSD_MRPC_SWING') return '16385';
  if (id === 'XAUUSD_MRPC_SWING_H4') return '16388';
  if (id === 'SMC_GOLD_PRO' || id === 'SMC_GOLD_CHALLENGE') return '15';
  if (id === 'MSM_SCALP') return '1';
  if (id === 'BREAKOUT_RETEST_FIB' || id === 'PDH_PDL_FVG_FIB' || id === 'PDH_PDL_BREAKOUT_FVG' || id === 'XAUUSD_SESSION_BREAKOUT') return '15';
  return '5';
}

/** Same numeric merge as Backtest → Chart “My setup” / catalog defaults. */
function applyBacktestAlignedParams(
  strategyId: string,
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
  const numeric = effectiveNumericParamsForStrategy(strategyId as StrategyId, catalogDefaults);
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
  const [strategyId, setStrategyId] = useState<string>('GOLD_SCALP');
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
  const [profitProtectMinRiskPct, setProfitProtectMinRiskPct] = useState('50');
  const [profitProtectRetracePct, setProfitProtectRetracePct] = useState('50');
  const [profitProtectBookPct, setProfitProtectBookPct] = useState('50');
  const [protectPresetId, setProtectPresetId] = useState<ProfitProtectPresetId>('off');
  const [protectCustomForm, setProtectCustomForm] = useState<ProfitProtectForm>({ ...EMPTY_PROFIT_PROTECT_FORM });
  const [lossGuardForm, setLossGuardForm] = useState<LossGuardForm>({ ...EMPTY_LOSS_GUARD_FORM });
  const [closeOnOppositeSignal, setCloseOnOppositeSignal] = useState(false);
  const [engineRunMode, setEngineRunMode] = useState<EngineRunMode>('off');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [challengeStartDate, setChallengeStartDate] = useState(() => readChallengeStartDateIst());
  const [challengeTier, setChallengeTier] = useState<ChallengeCapitalTier>(() => readChallengeTier());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'telegram'>('all');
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
  const telegramAlertsToday = session?.telegramAlertsToday ?? [];
  const filteredActivityLog = useMemo(() => {
    const rows = session?.activityLog ?? [];
    if (logFilter === 'telegram') {
      return rows.filter((entry) => /telegram/i.test(entry.message));
    }
    return rows;
  }, [logFilter, session?.activityLog]);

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
    if (row.timeframe) setTimeframe(normalizeSavedTimeframe(row.timeframe));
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
    if (row.profitProtectMinRiskPct !== undefined) setProfitProtectMinRiskPct(String(row.profitProtectMinRiskPct));
    if (row.profitProtectRetracePct !== undefined) setProfitProtectRetracePct(String(row.profitProtectRetracePct));
    if (row.profitProtectBookPct !== undefined) setProfitProtectBookPct(String(row.profitProtectBookPct));
    const protectUi = autoTradeSessionToProfitProtectUi(row);
    setProtectPresetId(protectUi.presetId);
    setProtectCustomForm(protectUi.customForm);
    setLossGuardForm(
      lossGuardToForm({
        enabled: row.lossGuardEnabled === true,
        bufferMode: row.lossGuardBufferMode,
        bufferPips: row.lossGuardBufferPips,
        bufferUsdPer001: row.lossGuardBufferUsd,
        reEntryDelaySec: row.lossGuardReEntryDelaySec,
        aiReentry: row.lossGuardAiReentry,
        aiReentrySlPoints: row.lossGuardAiSlPoints,
        aiReentryMinScore: row.lossGuardAiMinScore,
      }),
    );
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

  const mergeTelegramRuntime = useCallback((row: AutoTradeSession, patch: Partial<AutoTradeSession>) => ({
    ...row,
    ...patch,
    telegramWatchStrategies: patch.telegramWatchStrategies ?? row.telegramWatchStrategies,
    telegramAlertsToday: patch.telegramAlertsToday ?? row.telegramAlertsToday,
    activityLog: patch.activityLog ?? row.activityLog,
  }), []);

  const syncTelegramRuntime = useCallback(async () => {
    if (!activeAccountId) return;
    try {
      const qs = new URLSearchParams({ accountId: activeAccountId });
      const response = await fetch(`/api/auto-trade/telegram-sync?${qs.toString()}`, { cache: 'no-store' });
      const payload = (await response.json()) as {
        sessions?: Partial<AutoTradeSession>[];
      };
      if (!response.ok || !payload.sessions?.length) return;
      const patchByAccount = new Map(
        payload.sessions.map((row) => [row.accountId, row] as const),
      );
      setSessions((prev) =>
        prev.map((row) => {
          const patch = patchByAccount.get(row.accountId);
          return patch ? mergeTelegramRuntime(row, patch) : row;
        }),
      );
      setSession((prev) => {
        if (!prev) return prev;
        const patch = patchByAccount.get(prev.accountId);
        return patch ? mergeTelegramRuntime(prev, patch) : prev;
      });
      setLastSyncAt(new Date());
    } catch {
      /* fast poll */
    }
  }, [activeAccountId, mergeTelegramRuntime]);

  const loadSession = useCallback(async () => {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const rows = (await response.json()) as AutoTradeSession[] | { message?: string };
      if (!response.ok || !Array.isArray(rows)) return;
      setSessions(rows);
      const match = rows.find((row) => row.accountId === activeAccountId) ?? rows[0] ?? null;
      const hydrateKey = match ? `${match.id}:${match.accountId}` : '';
      if (hydrateKey !== hydratedSessionKeyRef.current) {
        hydratedSessionKeyRef.current = hydrateKey;
        const catalogDefaults = catalog.find((item) => item.id === match?.strategyId)?.defaults;
        applySession(match, { refreshForm: true, catalogDefaults });
      } else if (match) {
        setSession(match);
        setEngineRunMode(runModeFromSession(match));
      } else {
        setSession(null);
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

  const showPointRisk = deployUsesPointRisk(strategyId);
  const showGrowth = deployUsesCapitalGrowth(strategyId);
  const showChallenge = deployUsesChallengePlan(strategyId);
  const showTrailPyramid = deployUsesPyramidAndTrail(strategyId, enableCapitalGrowthMode);
  const showTelegramForm = deployShowTelegramSection(engineRunMode);
  const showProfitProtectPanel = showTrailPyramid && !enableCapitalGrowthMode && !enableTargetTrailing;

  const applyProfitProtectUi = useCallback((id: ProfitProtectPresetId, form: ProfitProtectForm) => {
    setProtectPresetId(id);
    setProtectCustomForm(form);
    const mapped = profitProtectPresetToAutoTradeSession(id, form);
    setEnableProfitProtect(mapped.enableProfitProtect);
    if (mapped.enableProfitProtect) setEnableTargetTrailing(false);
    else if (id === 'off') setEnableTargetTrailing((prev) => prev);
    setProfitProtectMinPoints(String(mapped.profitProtectMinPoints));
    setProfitProtectMinRiskPct(String(mapped.profitProtectMinRiskPct));
    setProfitProtectRetracePct(String(mapped.profitProtectRetracePct));
    setProfitProtectBookPct(String(mapped.profitProtectBookPct));
  }, []);

  const deployProfitProtect = useMemo(() => {
    if (enableCapitalGrowthMode || enableTargetTrailing) {
      return profitProtectPresetToAutoTradeSession('off', { ...EMPTY_PROFIT_PROTECT_FORM, enabled: false });
    }
    return profitProtectPresetToAutoTradeSession(protectPresetId, protectCustomForm);
  }, [enableCapitalGrowthMode, enableTargetTrailing, protectCustomForm, protectPresetId]);

  const telegramRuntimeActive = Boolean(
    session
    && engineActive
    && (
      session.telegramAlertsEnabled
      || (session.telegramWatchStrategies ?? []).some((row) => row.alertsEnabled !== false)
    ),
  );

  useEffect(() => {
    if (!activeAccountId) return;
    void loadSession();
    const fullMs = engineActive ? 12_000 : 20_000;
    const fullTimer = setInterval(() => void loadSession(), fullMs);
    let fastTimer: ReturnType<typeof setInterval> | undefined;
    if (telegramRuntimeActive) {
      void syncTelegramRuntime();
      fastTimer = setInterval(() => void syncTelegramRuntime(), 2_000);
    }
    return () => {
      clearInterval(fullTimer);
      if (fastTimer) clearInterval(fastTimer);
    };
  }, [activeAccountId, loadSession, syncTelegramRuntime, engineActive, telegramRuntimeActive]);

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
    const pickedStrategy = catalog.find((item) => item.id === strategyId);
    if (isCandlestickCatalogEntry(pickedStrategy)) {
      setBusy(busyKey ?? 'start');
      setError('');
      setInfo('');
      try {
        const lot = Number.parseFloat(volume);
        const body = buildCandlestickConfigUpsertBody({}, {
          enabled: mode !== 'off',
          symbol: symbol.trim(),
          timeframe: chartMinutesToCandlestickTf(Number(timeframe)),
          accountId: activeAccountId,
          telegramChatId: telegramChatId.trim(),
          notificationsEnabled: mode === 'telegram' || mode === 'both',
          mt5AutoTradeEnabled: mode === 'trade' || mode === 'both',
          mt5Volume: Number.isFinite(lot) ? lot : 0.01,
        });
        const response = await fetch(`/api/candlestick-strategies/${strategyId}/config`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const payload = await response.json();
        if (!response.ok) {
          setError(errorMessage(payload.message, 'Could not enable candlestick strategy.'));
          return;
        }
        setInfo(
          mode === 'off'
            ? 'Candlestick scanner disabled for this strategy.'
            : mode === 'telegram'
              ? 'Scanner + Telegram alerts on. MT5 auto-trade off.'
              : mode === 'trade'
                ? 'Scanner + MT5 auto-trade on. Telegram alerts off.'
                : 'Scanner, Telegram alerts, and MT5 auto-trade on.',
        );
      } catch {
        setError('Could not reach candlestick strategies API.');
      } finally {
        setBusy('');
      }
      return;
    }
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
        ...effectiveNumericParamsForStrategy(strategyId as StrategyId, catalogDefaults),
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
          enableProfitProtect: deployProfitProtect.enableProfitProtect,
          profitProtectMinPoints: deployProfitProtect.profitProtectMinPoints,
          profitProtectMinRiskPct: deployProfitProtect.profitProtectMinRiskPct,
          profitProtectRetracePct: deployProfitProtect.profitProtectRetracePct,
          profitProtectBookPct: deployProfitProtect.profitProtectBookPct,
          profitProtectFullCloseRetracePct: deployProfitProtect.profitProtectFullCloseRetracePct,
          profitProtectReEntryEnabled: deployProfitProtect.profitProtectReEntryEnabled,
          profitProtectReEntrySlPoints: deployProfitProtect.profitProtectReEntrySlPoints,
          profitProtectMaxCycles: deployProfitProtect.profitProtectMaxCycles,
          ...(() => {
            const lg = lossGuardFromForm(lossGuardForm);
            return {
              lossGuardEnabled: lg.enabled,
              lossGuardBufferPips: lg.bufferPips,
              lossGuardBufferMode: lg.bufferMode,
              lossGuardBufferUsd: lg.bufferUsdPer001,
              lossGuardReEntryDelaySec: lg.reEntryDelaySec,
              lossGuardAiReentry: lg.aiReentry,
              lossGuardAiSlPoints: lg.aiReentrySlPoints,
              lossGuardAiMinScore: lg.aiReentryMinScore,
            };
          })(),
          closeOnOppositeSignal: enableTargetTrailing ? false : closeOnOppositeSignal,
          telegramAlertsEnabled,
          preserveRuntime: opts?.preserveRuntime,
          activateTelegramOnly: opts?.activateTelegramOnly,
          ...(telegramDraft ? { telegramStrategyId: strategyId } : {}),
          telegramChatId: telegramChatId.trim(),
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
                {primaryTelegramOn || (alertsLive && !running) ? (
                  <>
                    {' · '}
                    <span className="auto-trade-alert-count" title="Alerts sent today (IST)">
                      {(session.telegramAlertsSentToday ?? 0)} alert{(session.telegramAlertsSentToday ?? 0) === 1 ? '' : 's'} today
                    </span>
                  </>
                ) : null}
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
                  {row.lastSignal ? ` · Last scan: ${row.lastSignal}` : ''}
                  {' · '}
                  <span
                    className={`auto-trade-alert-count${(row.alertsSentToday ?? 0) > 0 ? ' has-alerts' : ''}`}
                    title="Alerts sent today (IST)"
                  >
                    {row.alertsSentToday ?? 0} alert{(row.alertsSentToday ?? 0) === 1 ? '' : 's'} today
                  </span>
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
                <strong>Stop all</strong> halts MT5 and Telegram. <strong>Save settings</strong> does not stop a running engine.
              </p>
              <div className="broker-form-grid strategy-form-grid">
                <label>
                  <span className="field-label-row">Engine run mode<InfoTip k="atRunMode" /></span>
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
                  {isCandlestickCatalogEntry(selected) ? (
                    <span className="lab-strategy-desc">
                      Candlestick engine — Run mode controls scanner, Telegram, and MT5 auto-trade separately.{' '}
                      <Link href={`/candlestick-strategies/${strategyId}`}>Open settings</Link>
                    </span>
                  ) : null}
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
                <label>Symbol<SymbolInput value={symbol} onValueChange={setSymbol} required maxLength={32} /></label>
                <label>
                  <span className="field-label-row">Volume (lots; pyramid base)<InfoTip k="atVolume" /></span>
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
              {showChallenge && (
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
              )}
            </div>

            {showGrowth && (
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
                    <span>Enable capital growth mode on this session</span> <InfoTip k="atGrowth" />
                  </label>
                </div>
                <div className="broker-form-grid strategy-form-grid">
                  <label>
                    <span className="field-label-row">Min profit / trade ($)<InfoTip k="atGrowthProfit" /></span>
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
                    <span className="field-label-row">Max parallel entries<InfoTip k="atGrowthMaxOpen" /></span>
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
                    <span className="field-label-row">Base lot (before equity tiers)<InfoTip k="atGrowthBaseLot" /></span>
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
                    <span>Scale lot from broker equity (off = fixed base lot only)</span> <InfoTip k="atGrowthTiers" />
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
                    <span>Continuous entries (~12s scan + M5 robot when a slot is empty)</span> <InfoTip k="atGrowthContinuous" />
                  </label>
                  <label className="lab-toggle">
                    <input
                      type="checkbox"
                      checked={capitalGrowthAutoFlip}
                      onChange={(e) => setCapitalGrowthAutoFlip(e.target.checked)}
                      disabled={!enableCapitalGrowthMode}
                    />
                    <span>Auto close opposite: live M5 विरुद्धचे legs ~18s नंतर बंद (आडवे राहू शकतात)</span> <InfoTip k="atGrowthFlip" />
                  </label>
                </div>
            </div>
            )}

            {(showPointRisk || showChallenge) && !enableCapitalGrowthMode && (
            <div className="lab-section">
              <h3 className="lab-section-title"><Shield size={14} /> Risk &amp; target</h3>
              {showPointRisk && (
                <p className="lab-strategy-desc">
                  SL/TP caps sync with <Link href="/strategies">Strategies</Link> / backtest. TP 0 = strategy default.
                </p>
              )}
              {showChallenge && !showPointRisk && (
                <p className="lab-strategy-desc">Challenge uses tier lots and pip SL from the plan above — no point fields.</p>
              )}
              <div className="broker-form-grid strategy-form-grid">
                {showPointRisk && (
                  <>
                    <label><span className="field-label-row">Max SL (pts)<InfoTip k="atMaxSl" /></span><input value={stopLossPoints} onChange={(e) => setStopLossPoints(e.target.value)} inputMode="decimal" required /></label>
                    <label><span className="field-label-row">Target 1 (pts, 0=strategy)<InfoTip k="atTargets" /></span><input value={takeProfitPoints} onChange={(e) => setTakeProfitPoints(e.target.value)} inputMode="decimal" required /></label>
                    <label><span className="field-label-row">Target 2 (pts, 0=strategy)<InfoTip k="atTargets" /></span><input value={takeProfit2Points} onChange={(e) => setTakeProfit2Points(e.target.value)} inputMode="decimal" required /></label>
                    <label><span className="field-label-row">Target 3 (pts, 0=strategy)<InfoTip k="atTargets" /></span><input value={takeProfit3Points} onChange={(e) => setTakeProfit3Points(e.target.value)} inputMode="decimal" required /></label>
                    <label><span className="field-label-row">Trail buffer (pts)<InfoTip k="atTrailBuffer" /></span><input value={trailBufferPoints} onChange={(e) => setTrailBufferPoints(e.target.value)} inputMode="decimal" required /></label>
                  </>
                )}
                {showTrailPyramid && (
                  <>
                    <label className="lab-toggle">
                      <input
                        type="checkbox"
                        name="enableTargetTrailing"
                        checked={enableTargetTrailing}
                        onChange={(e) => setEnableTargetTrailing(e.target.checked)}
                      />
                      <span>Backtest exits (wick high trail)</span> <InfoTip k="atTrailing" />
                    </label>
                    <label>
                      <span className="field-label-row">Peak lock %<InfoTip k="atTrailLock" /></span>
                      <input
                        value={trailPeakLockPct}
                        onChange={(e) => setTrailPeakLockPct(e.target.value)}
                        inputMode="numeric"
                        min={1}
                        max={99}
                        disabled={!enableTargetTrailing}
                      />
                    </label>
                    <label>
                      <span className="field-label-row">Min book (pts, 0=off)<InfoTip k="atMinBook" /></span>
                      <input
                        value={trailMinProfitLockPoints}
                        onChange={(e) => setTrailMinProfitLockPoints(e.target.value)}
                        inputMode="decimal"
                        disabled={!enableTargetTrailing}
                      />
                    </label>
                    <label className="lab-toggle">
                      <input type="checkbox" checked={enablePyramidLayers} onChange={(e) => setEnablePyramidLayers(e.target.checked)} />
                      <span>Pyramid layers</span> <InfoTip k="atPyramid" />
                    </label>
                    <label>
                      <span className="field-label-row">Max layers<InfoTip k="atMaxLayers" /></span>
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
                      <span className="field-label-row">Layer step (pts)<InfoTip k="atLayerStep" /></span>
                      <input
                        value={pyramidStepPoints}
                        onChange={(e) => setPyramidStepPoints(e.target.value)}
                        inputMode="decimal"
                        disabled={!enablePyramidLayers}
                      />
                    </label>
                    {!enableTargetTrailing && (
                      <>
                        <label>
                          <span className="field-label-row">Early exit ($)<InfoTip k="atEarlyExit" /></span>
                          <input value={takeProfitMoney} onChange={(e) => setTakeProfitMoney(e.target.value)} inputMode="decimal" placeholder="0 = off" />
                        </label>
                        <label className="lab-toggle">
                          <input type="checkbox" checked={closeOnOppositeSignal} onChange={(e) => setCloseOnOppositeSignal(e.target.checked)} />
                          <span>Close on opposite signal</span> <InfoTip k="atOpposite" />
                        </label>
                      </>
                    )}
                  </>
                )}
                {!showChallenge && (
                  <label>
                    <span className="field-label-row">Daily pts cap (0=off)<InfoTip k="atDailyCap" /></span>
                    <input value={dailyProfitPointsTarget} onChange={(e) => setDailyProfitPointsTarget(e.target.value)} inputMode="decimal" />
                  </label>
                )}
              </div>
            </div>
            )}

            {showProfitProtectPanel && (
            <div className="lab-section">
              <h3 className="lab-section-title"><Shield size={14} /> Profit protection (MT5) <InfoTip k="ppMain" /></h3>
              <p className="lab-strategy-desc">
                Same presets as backtest (Off, Auto classic, Telegram standard / ladder, Custom). Target trailing must stay off. Save settings or Start to persist on the session.
              </p>
              <ProfitProtectionConfigPanel
                presetId={protectPresetId}
                onSelectPreset={applyProfitProtectUi}
                customForm={protectCustomForm}
                onCustomFormChange={(form) => {
                  setProtectCustomForm(form);
                  if (protectPresetId === 'custom') applyProfitProtectUi('custom', form);
                }}
                disabled={!!busy}
                footer={(
                  <>
                  <LossGuardFields value={lossGuardForm} onChange={setLossGuardForm} disabled={!!busy} />
                  <p className="lab-strategy-desc">Early exit works only when the session holds one bot position (not basket / capital growth).</p>
                  <div className="manual-trade-actions" style={{ marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="lab-secondary-btn"
                      disabled={!!busy || !activeAccountId}
                      onClick={(e) => void deployRunMode(engineRunMode, e, 'save', { preserveRuntime: true })}
                    >
                      Save protection to session
                    </button>
                  </div>
                  </>
                )}
              />
            </div>
            )}

            {showTrailPyramid && enableTargetTrailing && !enableCapitalGrowthMode && (
              <p className="lab-strategy-desc" style={{ marginTop: '-0.35rem' }}>
                Turn off <strong>Backtest exits (wick high trail)</strong> above to use profit protection presets.
              </p>
            )}

            {showTelegramForm && (
            <div className="lab-section">
                <h3 className="lab-section-title"><Radio size={14} /> Telegram alerts</h3>
                <p className="lab-strategy-desc">
                  Run mode चालू ठेव. Bot token + chat ID API .env मध्ये. Optional chat override खाली.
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
                {session?.telegramConfigured && (
                  <p className="lab-strategy-desc" role="status">
                    Alerts deliver to Telegram group{' '}
                    <strong>{session.telegramDeliveryChatId ?? session.telegramDefaultChatId ?? '—'}</strong>
                    {session.telegramChatId?.trim()
                      ? ' (session override). Clear the field below and save to use only API .env group.'
                      : ' (API TELEGRAM_CHAT_ID). Bot must be a member/admin in that group.'}
                  </p>
                )}
                <div className="broker-form-grid strategy-form-grid">
                  <label>
                    <span className="field-label-row">Chat ID override (optional)<InfoTip k="atChatId" /></span>
                    <input
                      value={telegramChatId}
                      onChange={(e) => setTelegramChatId(e.target.value)}
                      placeholder={session?.telegramDefaultChatId ?? 'Uses server group if empty'}
                      autoComplete="off"
                    />
                  </label>
                </div>
                {!showProfitProtectPanel ? (
                  <p className="lab-strategy-desc" style={{ marginTop: '0.65rem' }}>
                    MT5 profit protection presets are in <strong>Profit protection (MT5)</strong> when target trailing is off.
                  </p>
                ) : null}
            </div>
            )}

            {strategyParamKeys.length > 0 && (
            <div className="lab-section">
              <h3 className="lab-section-title"><Target size={14} /> Strategy parameters</h3>
              <p className="lab-strategy-desc">Logic tunables for this robot — saved with Start / Save settings.</p>
              <div className="broker-form-grid strategy-form-grid">
                {strategyParamKeys.map((key) => {
                  const label = key.replace(/([A-Z])/g, ' $1').trim();
                  const inputId = `strategy-param-${key}`;
                  const helpId = `${inputId}-help`;
                  return (
                    <div className="strategy-param-field" key={key}>
                      <div className="strategy-param-heading">
                        <label htmlFor={inputId}>{label}</label>
                        <span className="strategy-param-help">
                          <button type="button" className="strategy-param-help-button" aria-label={`${label} माहिती`} aria-describedby={helpId} onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur(); }}>
                            <Info size={14} aria-hidden="true" />
                          </button>
                          <span role="tooltip" id={helpId} className="strategy-param-tooltip">{strategyParamHelp(strategyId, key)}</span>
                        </span>
                      </div>
                      <input id={inputId} value={params[key]} onChange={(e) => setParams((c) => ({ ...c, [key]: e.target.value }))} inputMode="decimal" required />
                    </div>
                  );
                })}
              </div>
            </div>
            )}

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
          <section className="section-panel auto-trade-tg-today-panel">
            <div className="panel-heading strategy-panel-head">
              <div>
                <span className="eyebrow">TELEGRAM · IST</span>
                <h2>Alerts sent today</h2>
              </div>
              <button type="button" className="lab-secondary-btn" onClick={() => void loadSession()}>
                Refresh
              </button>
            </div>
            {telegramAlertsToday.length === 0 ? (
              <p className="auto-trade-tg-today-empty">
                No Telegram entry alerts today. Count on add-on cards comes from this list after a signal is sent
                (engine log keeps only the last 60 lines — use this panel to see today&apos;s alerts).
              </p>
            ) : (
              <ul className="auto-trade-tg-today-list">
                {telegramAlertsToday.map((alert) => (
                  <li key={alert.key} className="auto-trade-tg-today-item">
                    <span className="auto-trade-tg-today-time">{alert.timeIst} IST</span>
                    <span className="auto-trade-tg-today-strategy">{strategyDisplayName(catalog, alert.strategyId)}</span>
                    <span className={`auto-trade-tg-today-side side-${alert.side.toLowerCase()}`}>{alert.side}</span>
                    <span className="auto-trade-tg-today-levels">
                      {alert.symbol} entry {alert.entry.toFixed(2)} · SL {alert.stopLoss.toFixed(2)} · TP1{' '}
                      {alert.tp1.toFixed(2)}
                    </span>
                    <span className="auto-trade-tg-today-meta">
                      {alert.messageId ? `Group msg #${alert.messageId}` : 'Sent to delivery group'}
                      {alert.exit !== 'OPEN' ? ` · ${alert.exit}` : ' · OPEN'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section-panel auto-trade-log-panel">
            <div className="panel-heading strategy-panel-head">
              <div>
                <span className="eyebrow">ACTIVITY</span>
                <h2>Engine log</h2>
              </div>
              <div className="auto-trade-log-filters">
                <button
                  type="button"
                  className={`lab-secondary-btn${logFilter === 'all' ? ' active' : ''}`}
                  onClick={() => setLogFilter('all')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`lab-secondary-btn${logFilter === 'telegram' ? ' active' : ''}`}
                  onClick={() => setLogFilter('telegram')}
                >
                  Telegram
                </button>
                <button type="button" className="lab-secondary-btn" onClick={() => void loadSession()}>
                  Refresh
                </button>
              </div>
            </div>
            {(session?.activityLog?.length ?? 0) === 0 ? (
              <div className="strategy-results-empty">
                <Radio size={22} />
                <strong>No log entries yet</strong>
                <p>Start auto trade — opens, closes, errors, and daily trade count appear here.</p>
              </div>
            ) : filteredActivityLog.length === 0 ? (
              <p className="auto-trade-tg-today-empty">
                No Telegram lines in the last 60 log entries — open <strong>Alerts sent today</strong> above for full
                IST history.
              </p>
            ) : (
              <ul className="auto-trade-log-list">
                {filteredActivityLog.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className={`auto-trade-log-item kind-${entry.kind.toLowerCase()}`}>
                    <span className="auto-trade-log-time">{new Date(entry.at).toLocaleString()}</span>
                    <span className="auto-trade-log-kind">{entry.kind}</span>
                    <span className="auto-trade-log-msg">{entry.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <BrokerTradeHistoryPanel pageSize={50} variant="sidebar" />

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
