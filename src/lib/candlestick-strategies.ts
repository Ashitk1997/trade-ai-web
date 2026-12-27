export const CANDLESTICK_STRATEGY_IDS = [
  'BULLISH_ENGULFING',
  'MORNING_STAR',
  'HAMMER',
  'BEARISH_ENGULFING',
  'EVENING_STAR',
  'SHOOTING_STAR',
] as const;

export type CandlestickStrategyId = (typeof CANDLESTICK_STRATEGY_IDS)[number];

export function isCandlestickStrategyId(id: string): id is CandlestickStrategyId {
  return (CANDLESTICK_STRATEGY_IDS as readonly string[]).includes(id);
}

export function isCandlestickCatalogEntry(
  row?: { id?: string; engine?: string } | null,
): boolean {
  if (!row) return false;
  return row.engine === 'candlestick' || isCandlestickStrategyId(row.id ?? '');
}

/** Map chart/backtest timeframe values to candlestick API timeframes. */
export function chartMinutesToCandlestickTf(minutes: number): string {
  // The timeframe pickers use MT5 codes for the hours.
  const n = minutes === 16385 ? 60 : minutes === 16388 ? 240 : Math.round(minutes);
  if (n <= 1) return '1M';
  if (n <= 5) return '5M';
  if (n <= 15) return '15M';
  if (n <= 30) return '30M';
  if (n <= 60) return '1H';
  if (n <= 240) return '4H';
  if (n >= 1440) return '1D';
  return '15M';
}

/** Fields allowed by API UpsertCandlestickConfigDto (avoid forbidNonWhitelisted 400). */
export type CandlestickConfigUpsert = {
  enabled?: boolean;
  symbol?: string;
  timeframe?: string;
  broker?: string;
  entryMode?: string;
  pipSizeOverride?: number;
  swingLeftBars?: number;
  swingRightBars?: number;
  minimumRiskReward?: number;
  telegramChatId?: string;
  notificationsEnabled?: boolean;
  accountId?: string;
  mt5AutoTradeEnabled?: boolean;
  mt5Volume?: number;
};

export function buildCandlestickConfigUpsertBody(
  current: Record<string, unknown>,
  patch: Record<string, unknown>,
): CandlestickConfigUpsert {
  const merged = { ...current, ...patch };
  const body: Partial<CandlestickConfigUpsert> = {};
  const keys: (keyof CandlestickConfigUpsert)[] = [
    'enabled',
    'symbol',
    'timeframe',
    'broker',
    'entryMode',
    'pipSizeOverride',
    'swingLeftBars',
    'swingRightBars',
    'minimumRiskReward',
    'telegramChatId',
    'notificationsEnabled',
    'accountId',
    'mt5AutoTradeEnabled',
    'mt5Volume',
  ];
  for (const key of keys) {
    const v = merged[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && v.trim() === '' && key !== 'telegramChatId') continue;
    (body as Record<string, unknown>)[key] = v;
  }
  const out: CandlestickConfigUpsert = { ...body };
  if (patch.enabled !== undefined) out.enabled = Boolean(patch.enabled);
  if (patch.mt5AutoTradeEnabled !== undefined) out.mt5AutoTradeEnabled = Boolean(patch.mt5AutoTradeEnabled);
  if (patch.mt5Volume !== undefined) {
    const n = Number(patch.mt5Volume);
    if (Number.isFinite(n)) out.mt5Volume = n;
  }
  if ('telegramChatId' in patch && typeof patch.telegramChatId === 'string') {
    out.telegramChatId = patch.telegramChatId.trim();
  }
  return out;
}

export function apiErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const row = payload as { message?: string | string[] };
  if (Array.isArray(row.message)) return row.message.join(' ');
  if (typeof row.message === 'string' && row.message.trim()) return row.message;
  return fallback;
}