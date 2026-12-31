import {
  lossGuardFromForm,
  lossGuardToForm,
  reentrySlFromForm,
  reentrySlToForm,
  type ReentrySlFormRow,
  type ReentrySlRow,
  type LossGuardForm,
  type LossGuardSettings,
} from './profit-protect-types';

export type FusionTradeOutcome = {
  tp1Hit?: boolean;
  tp2Hit?: boolean;
  tp3Hit?: boolean;
  slHit?: boolean;
  firstEvent?: string;
  bestHitPts?: number;
  maxHighPts?: number;
  returnFromHighPts?: number;
  slLossPts?: number;
  slWickOnly?: boolean;
  summaryMr?: string;
  summaryEn?: string;
};

export type FusionAlert = {
  _id?: string;
  symbol?: string;
  timeframe?: string;
  decision?: string;
  finalScore?: number;
  technicalScore?: number;
  newsScore?: number;
  socialScore?: number;
  pulseSummary?: string;
  marketPulse?: string;
  geminiExplain?: string;
  entry?: number;
  sl?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  learnedStrategy?: string;
  learnedStrategyCount?: number;
  learnedStrategyNote?: string;
  signalStrategy?: string;
  signalStrategySource?: string;
  tradeOutcome?: FusionTradeOutcome;
  signalEntry?: number;
  signalSl?: number;
  signalTp1?: number;
  signalTp2?: number;
  signalTp3?: number;
  /** Highest target reached before the SL; USD on 0.01 lot with the usual spread taken off. */
  result?: {
    status: 'LIVE' | 'TP1' | 'TP2' | 'TP3' | 'SL' | 'NO_DATA';
    open: boolean;
    points?: number;
    usd?: number;
    endedAt?: string;
  };
  telegramSentAt?: string;
  telegramTp1At?: string;
  telegramTp2At?: string;
  telegramTp3At?: string;
  mt5AutoTradeAt?: string;
  mt5AutoTradeError?: string;
  mt5TradeExecutions?: FusionMt5Execution[];
  createdAt?: string;
};

export type FusionAlertFilter = {
  /** Calendar days in IST with today as the last; 0 = all. */
  days?: number;
  timeframe?: string;
  side?: string;
};

export type FusionPnlSummary = {
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  netUsd: number;
  profitFactor: number | null;
  avgWin: number | null;
  avgLoss: number | null;
};

type FusionPnlDays = { daily: { day: string; trades: number; net: number; cumulative: number }[] };

export type FusionMt5Trade = {
  alertId: string;
  ticket: number;
  accountLogin?: string;
  side: string;
  volume: number;
  usd: number;
  open: boolean;
  settled: boolean;
};

export type FusionPerformance = {
  mt5: FusionPnlSummary & FusionPnlDays & { openTrades: number; openUsd: number; unsettled: number };
  alerts: FusionPnlSummary & FusionPnlDays & { counts: Record<'TP1' | 'TP2' | 'TP3' | 'SL' | 'LIVE' | 'NO_DATA', number> };
  withoutQuietHours: { from: number; to: number; mt5: FusionPnlSummary; alerts: FusionPnlSummary };
  trades: FusionMt5Trade[];
};

const alertQuery = (filter: FusionAlertFilter, limit?: number) => {
  const query = new URLSearchParams();
  if (limit) query.set('limit', String(limit));
  if (filter.days) query.set('days', String(filter.days));
  if (filter.timeframe) query.set('timeframe', filter.timeframe);
  if (filter.side) query.set('side', filter.side);
  const text = query.toString();
  return text ? `?${text}` : '';
};

export type FusionMt5Execution = {
  tradeTicket: number;
  accountId?: string;
  tradePending?: boolean;
  entryPrice?: number;
  profitProtectPhase?: string;
};

export type FusionMt5ProfitProtectUi = {
  /** Off: new trades close only at the signal's SL or last TP. Missing = on. */
  enabled?: boolean;
  /** Peak lock % (50–99). First book when profit retraces from high. */
  bookPct?: number;
  /** Lots to close on first peak book (1–100). */
  bookVolumePct?: number;
  /** Optional retrace % from peak for first book (else 100 − bookPct). */
  bookRetracePct?: number;
  reEntryEnabled?: boolean;
  maxCycles?: number;
  reEntrySlPoints?: number;
  /** Per-symbol re-entry SL (API shape). */
  reEntrySlBySymbol?: ReentrySlRow[];
  /** UI-only editable form of reEntrySlBySymbol. */
  reEntrySlRows?: ReentrySlFormRow[];
  /** Early exit before SL (API shape). */
  lossGuard?: LossGuardSettings;
  /** UI-only editable form of lossGuard (strings while typing). */
  lossGuardForm?: LossGuardForm;
};

export type FusionMt5AccountRow = {
  accountId: string;
  volume: number;
  profitProtect?: FusionMt5ProfitProtectUi;
};

export type FusionSettings = {
  _id?: string;
  ownerId?: string;
  createdAt?: string;
  updatedAt?: string;
  defaultAlertTimeframes?: string[];
  perSymbol?: Record<string, string[]>;
  pushEnabled?: boolean;
  telegramEnabled?: boolean;
  telegramChatId?: string;
  newsTelegramChatId?: string;
  newsAlertsEnabled?: boolean;
  calendarAlertsEnabled?: boolean;
  intelCautionTelegramEnabled?: boolean;
  intelCautionTelegramIntervalMin?: number;
  intelCautionTelegramCooldownMin?: number;
  weightTechnical?: number;
  weightNews?: number;
  weightSocial?: number;
  learnedStrategyAlertsEnabled?: boolean;
  learnedStrategyMinOccurrence?: number;
  /** At TP1 the SL moves to the entry (alert replies and MT5 trades). */
  slTrail?: boolean;
  mt5AutoTradeEnabled?: boolean;
  /** A trade for every alert, also while an earlier one of the same side runs. */
  mt5AutoTradeEveryAlert?: boolean;
  mt5AutoTradeAccounts?: FusionMt5AccountRow[];
  mt5AutoTradeEntryTolerancePoints?: number;
  mt5AutoTradeOmitTakeProfit?: boolean;
  /** Minimum IST-day P&L (USD) — floor only; trading continues after met. 0 = off. */
  mt5AutoTradeDailyMinProfitUsd?: number;
  /** Close Fusion losers when P&L within this USD above min (after min met). 0 = auto. */
  mt5AutoTradeDailyMinProfitApproachUsd?: number;
  /** Client-side bundle; merged into mt5AutoTradeAccounts on save. */
  mt5ProfitProtect?: FusionMt5ProfitProtectUi;
};

export type FusionMt5DailyPnlAccount = {
  accountId: string;
  istDay: string;
  realizedUsd: number;
  floatingUsd: number;
  totalPnlUsd: number;
  dailyMinProfitUsd: number;
  dailyMinProfitApproachUsd: number;
  minProfitMet: boolean;
  floorGuardActive: boolean;
  stopReason?: string;
};

export type FusionMt5DailyPnlSnapshot = {
  mt5AutoTradeDailyMinProfitUsd: number;
  mt5AutoTradeDailyMinProfitApproachUsd: number;
  accounts: FusionMt5DailyPnlAccount[];
};

function normalizeAccountId(id: unknown): string {
  if (id == null) return '';
  if (typeof id === 'string') return id.trim();
  if (typeof id === 'object' && id !== null && '$oid' in id) return String((id as { $oid: string }).$oid);
  return String(id).trim();
}

/** Map API settings → UI (profit protect from first MT5 account row). */
export function enrichFusionSettingsFromApi(raw: FusionSettings): FusionSettings {
  const accounts = (raw.mt5AutoTradeAccounts ?? [])
    .map(row => ({
      ...row,
      accountId: normalizeAccountId(row.accountId),
    }))
    .filter(row => row.accountId);
  const fp = accounts[0]?.profitProtect;
  return {
    ...raw,
    mt5AutoTradeEnabled: Boolean(raw.mt5AutoTradeEnabled),
    mt5AutoTradeAccounts: accounts,
    mt5ProfitProtect: {
      enabled: fp?.enabled !== false,
      bookPct: fp?.bookPct ?? 75,
      bookVolumePct: fp?.bookVolumePct ?? 50,
      bookRetracePct: fp?.bookRetracePct,
      reEntryEnabled: fp?.reEntryEnabled === true,
      maxCycles: fp?.maxCycles ?? 0,
      reEntrySlPoints: fp?.reEntrySlPoints ?? 10,
      reEntrySlRows: reentrySlToForm(fp?.reEntrySlBySymbol),
      lossGuardForm: lossGuardToForm(fp?.lossGuard),
    },
  };
}

const FUSION_SETTINGS_SAVE_KEYS = [
  'defaultAlertTimeframes',
  'perSymbol',
  'telegramEnabled',
  'telegramChatId',
  'newsTelegramChatId',
  'pushEnabled',
  'newsAlertsEnabled',
  'calendarAlertsEnabled',
  'intelCautionTelegramEnabled',
  'intelCautionTelegramIntervalMin',
  'intelCautionTelegramCooldownMin',
  'weightTechnical',
  'weightNews',
  'weightSocial',
  'learnedStrategyAlertsEnabled',
  'learnedStrategyMinOccurrence',
  'slTrail',
  'mt5AutoTradeEnabled',
  'mt5AutoTradeEveryAlert',
  'mt5AutoTradeEntryTolerancePoints',
  'mt5AutoTradeOmitTakeProfit',
] as const satisfies readonly (keyof FusionSettings)[];

/** Merge UI profit-protect into each account before save; strip Mongo / read-only fields. */
export function prepareFusionSettingsForSave(
  settings: FusionSettings & Record<string, unknown>,
): Partial<FusionSettings> {
  const { mt5ProfitProtect } = settings;
  const reOn = mt5ProfitProtect?.reEntryEnabled === true;
  const cycles = reOn ? Math.min(5, Math.max(1, mt5ProfitProtect?.maxCycles ?? 1)) : 0;
  const slPts = Math.min(500, Math.max(0.01, mt5ProfitProtect?.reEntrySlPoints ?? 10));
  const bookPct = Math.min(99, Math.max(50, Number(mt5ProfitProtect?.bookPct ?? 75) || 75));
  const bookVolumePct = Math.min(100, Math.max(1, Number(mt5ProfitProtect?.bookVolumePct ?? 50) || 50));
  const bookRetraceRaw = mt5ProfitProtect?.bookRetracePct;
  const bookRetracePct =
    bookRetraceRaw !== undefined && bookRetraceRaw !== null && String(bookRetraceRaw).trim() !== ''
      ? Math.min(99, Math.max(1, Number(bookRetraceRaw) || 0))
      : undefined;
  const lossGuard = mt5ProfitProtect?.lossGuardForm
    ? lossGuardFromForm(mt5ProfitProtect.lossGuardForm)
    : mt5ProfitProtect?.lossGuard;
  const seenAccountIds = new Set<string>();
  const validAccounts = (settings.mt5AutoTradeAccounts ?? []).filter((a) => {
    const id = normalizeAccountId(a.accountId);
    if (!id || seenAccountIds.has(id)) return false;
    seenAccountIds.add(id);
    return true;
  });
  const accounts = validAccounts.map((a) => ({
    accountId: normalizeAccountId(a.accountId),
    volume: a.volume,
    profitProtect: {
      enabled: mt5ProfitProtect?.enabled !== false,
      bookPct,
      bookVolumePct,
      ...(bookRetracePct !== undefined ? { bookRetracePct } : {}),
      minPeakMode: 'RISK_PCT',
      minRiskPct: 50,
      fullCloseRetracePct: 40,
      targetLadderEnabled: true,
      targetLadderTp1Pct: 25,
      targetLadderTp2Pct: 25,
      untilTpOnly: true,
      oppositeFilter: true,
      reEntryEnabled: reOn,
      maxCycles: cycles,
      reEntrySlPoints: slPts,
      ...(mt5ProfitProtect?.reEntrySlRows ? { reEntrySlBySymbol: reentrySlFromForm(mt5ProfitProtect.reEntrySlRows) } : {}),
      reEntryUseLastBookVolume: true,
      ...(lossGuard ? { lossGuard } : {}),
    },
  }));

  const payload: Partial<FusionSettings> = {};
  for (const key of FUSION_SETTINGS_SAVE_KEYS) {
    const value = settings[key];
    if (value !== undefined) (payload as Record<string, unknown>)[key] = value;
  }
  payload.mt5AutoTradeEnabled = settings.mt5AutoTradeEnabled === true;
  if (accounts.length > 0) payload.mt5AutoTradeAccounts = accounts;
  else if (settings.mt5AutoTradeEnabled === false) payload.mt5AutoTradeAccounts = [];
  if ('telegramChatId' in payload) {
    payload.telegramChatId = String(payload.telegramChatId ?? '').trim();
  }
  if ('newsTelegramChatId' in payload) {
    payload.newsTelegramChatId = String(payload.newsTelegramChatId ?? '').trim();
  }
  return payload;
}

export type FusionVerifyResult = {
  total: number;
  passed: number;
  results: { symbol: string; timeframe: string; ok: boolean; received: number; error?: string }[];
};

export type FusionMarketBias = {
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  scoreLean?: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  avgFinalScore?: number;
  minScoreForAlert?: number;
  label_en: string;
  label_mr: string;
  label_hi: string;
  action_en?: string;
  action_mr?: string;
  action_hi?: string;
  closestToSignal?: {
    symbol: string;
    timeframe: string;
    finalScore: number;
    neededSide: 'BUY' | 'SELL';
    pointsAway: number;
  };
  buyCount: number;
  sellCount: number;
  waitCount: number;
  marketPulse: string;
  evaluatedAt: string;
  waitRows?: {
    symbol: string;
    timeframe: string;
    finalScore: number;
    decision: string;
    pulseSummary: string;
  }[];
};

export type FusionStatus = {
  summary_mr?: string;
  market_bias?: FusionMarketBias | null;
  checks: {
    mrpc: boolean;
    gemini: boolean;
    telegram?: boolean;
    candles_in_db: number;
    journal_calls: number;
    alerts_saved: number;
  };
  hint_mr?: string;
  alert_timeframes?: string[];
  auto_scan?: {
    enabled: boolean;
    intervalMs: number;
    lastRunAt: string | null;
    note_mr?: string;
  };
};

export type FusionJournalEntry = {
  _id: string;
  callAt: string;
  symbol: string;
  side: string;
  entry: number;
  sl: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  notes?: string;
  hasStudy?: boolean;
};

export type FusionLearnedStrategy = {
  name: string;
  tags: string[];
  description?: string;
  occurrenceCount: number;
  enabled?: boolean;
};

export type FusionStudyDetail = {
  entryWhy?: { mr?: string; en?: string };
  slWhy?: { mr?: string; en?: string };
  tpBasis?: {
    noteMr?: string;
    noteEn?: string;
    tp1?: { price?: number; rMultiple?: number; basisMr?: string; basisEn?: string };
    tp2?: { price?: number; rMultiple?: number; basisMr?: string; basisEn?: string };
    tp3?: { price?: number; rMultiple?: number; basisMr?: string; basisEn?: string };
  };
  outcome?: {
    tp1Hit?: boolean;
    tp2Hit?: boolean;
    tp3Hit?: boolean;
    slHit?: boolean;
    firstEvent?: string;
    whyMissedMr?: string;
    whyMissedEn?: string;
    profit?: {
      tp1Pts?: number;
      tp2Pts?: number;
      tp3Pts?: number;
      bestHitPts?: number;
      maxHighPts?: number;
      returnFromHighPts?: number;
      closeAfterPeakPts?: number;
      summaryMr?: string;
      summaryEn?: string;
    };
  };
};

export type FusionJournalStudy = {
  entry: FusionJournalEntry;
  analysis: {
    strategyTags?: string[];
    reasonMr?: string;
    reasonEn?: string;
    reasonHi?: string;
    featuresSummary?: {
      strategy_name?: string;
      confidence?: string;
      candleCount?: number;
      studyDetail?: FusionStudyDetail;
    };
  };
  meta?: {
    message_mr?: string;
    message_en?: string;
    cached?: boolean;
    candlesUsed?: number;
    timeframeUsed?: string;
    callAt?: string;
    multiTfCounts?: Record<string, number>;
  };
};

export type FusionNewsItem = {
  _id?: string;
  title: string;
  source?: string;
  url?: string;
  sentiment: number;
  impact: string;
  impactScore: number;
  impactNoteEn?: string;
  impactNoteMr?: string;
  symbols: string[];
  isNew?: boolean;
  minutesAgo?: number;
  alertSentAt?: string;
};

export type FusionCalendarEvent = {
  title: string;
  country: string;
  eventAt: string;
  impact: string;
  forecast?: string;
  previous?: string;
  symbols: string[];
};

export type FusionIntelCaution = {
  symbol: string;
  evaluatedAt: string;
  price?: number;
  priceLabel?: string;
  atr15m?: number;
  atrLabel?: string;
  directionLean: 'BUY' | 'SELL' | 'NEUTRAL';
  avgNewsSentiment: number;
  eventRisk: 'normal' | 'elevated' | 'extreme';
  tradeMode: 'trade_ok' | 'wait';
  rangeLow?: number;
  rangeHigh?: number;
  stretchLow?: number;
  stretchHigh?: number;
  rangeLowLabel?: string;
  rangeHighLabel?: string;
  stretchLowLabel?: string;
  stretchHighLabel?: string;
  nearestHighEvent?: { title: string; minutesUntil: number; impact: string };
  label_en: string;
  label_mr: string;
  label_hi: string;
  candlesMissing?: boolean;
};

async function fusionFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/fusion-agent${path}`, { ...init, cache: 'no-store' });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || res.statusText || 'Request failed');
  }
  return res.json() as Promise<T>;
}

export const fusionAgentApi = {
  status: () => fusionFetch<FusionStatus>('/status'),
  alerts: (filter: FusionAlertFilter = {}, limit = 50) => fusionFetch<FusionAlert[]>(`/alerts${alertQuery(filter, limit)}`),
  alertPerformance: (filter: FusionAlertFilter = {}) => fusionFetch<FusionPerformance>(`/alerts/performance${alertQuery(filter)}`),
  runScan: () =>
    fusionFetch<{ created: number; marketPulse: string; marketBias: FusionMarketBias }>(
      '/alerts/run',
      { method: 'POST' },
    ),
  marketPulse: () => fusionFetch<{ bias?: FusionMarketBias; marketPulse: string }>('/sentiment/pulse'),
  cleanupAlertDuplicates: () =>
    fusionFetch<{ removed: number }>('/alerts/cleanup-duplicates', { method: 'POST' }),
  deleteAllAlerts: () => fusionFetch<{ deleted: number }>('/alerts', { method: 'DELETE' }),
  settings: () => fusionFetch<FusionSettings>('/settings'),
  mt5DailyPnl: async () => {
    const res = await fetch('/api/brokers/accounts/daily-min-profit-pnl', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const payload = (await res.json()) as { accounts?: FusionMt5DailyPnlAccount[] };
    return { accounts: payload.accounts ?? [] };
  },
  saveSettings: (body: Partial<FusionSettings>) =>
    fusionFetch<FusionSettings>('/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  verifyMrpc: () => fusionFetch<FusionVerifyResult>('/market/verify-pairs', { method: 'POST' }),

  journal: () => fusionFetch<FusionJournalEntry[]>('/journal'),
  importCsv: (csv: string) =>
    fusionFetch<{ imported: number; skipped?: number }>('/journal/import/csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv }),
    }),
  importExcel: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/fusion-agent/journal/import/excel', { method: 'POST', body: fd });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      throw new Error(body.message || res.statusText);
    }
    return res.json() as Promise<{ imported: number; skipped?: number; rows: number }>;
  },
  analyzeJournal: (id: string, force = false) =>
    fusionFetch<FusionJournalStudy>(`/journal/${id}/analyze${force ? '?force=true' : ''}`, { method: 'POST' }),
  getStudy: (id: string) => fusionFetch<FusionJournalStudy>(`/journal/${id}/study`),
  learned: () => fusionFetch<FusionLearnedStrategy[]>('/journal/strategies/learned'),
  rebuildLearned: () =>
    fusionFetch<{ strategies: number; calls: number }>('/journal/strategies/rebuild-learned', { method: 'POST' }),
  toggleLearned: (name: string, enabled: boolean) =>
    fusionFetch<FusionLearnedStrategy>(`/journal/strategies/learned/${encodeURIComponent(name)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    }),
  cleanupJournal: () => fusionFetch<{ removed: number }>('/journal/cleanup-duplicates', { method: 'POST' }),

  news: (symbol?: string, limit = 8) => {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (symbol && symbol !== 'ALL') params.set('symbol', symbol);
    return fusionFetch<FusionNewsItem[]>(`/news?${params.toString()}`);
  },
  pollNews: () => fusionFetch<{ ingested: number; alerted: number }>('/news/poll', { method: 'POST' }),
  calendar: () => fusionFetch<FusionCalendarEvent[]>('/news/calendar?limit=40&upcoming=1'),
  syncCalendar: () => fusionFetch<{ synced: number }>('/news/calendar/sync', { method: 'POST' }),
  intelCaution: (symbol = 'XAUUSD') =>
    fusionFetch<FusionIntelCaution>(`/news/caution?symbol=${encodeURIComponent(symbol)}`),
};