export {
  apiErrorMessage,
  CANDLESTICK_STRATEGY_IDS,
  chartMinutesToCandlestickTf,
} from '@/lib/candlestick-strategies';

export function isIndiaBacktestSelectKey(key: string): boolean {
  return key.startsWith('in:');
}

export function indiaStrategyIdFromSelectKey(key: string): string {
  return key.startsWith('in:') ? key.slice(3) : key;
}

export const INDIA_INSTRUMENT_PRESETS = [
  { instrumentKey: 'NSE_INDEX|Nifty 50', symbol: 'NIFTY', label: 'Nifty 50 (ITM CE/PE)' },
  { instrumentKey: 'BSE_INDEX|SENSEX', symbol: 'SENSEX', label: 'Sensex (ITM CE/PE)' },
  { instrumentKey: 'NSE_INDEX|Nifty Bank', symbol: 'BANKNIFTY', label: 'Bank Nifty (optional)' },
] as const;

export type IndiaCandlestickConfigUpsert = {
  enabled?: boolean;
  instrumentKey?: string;
  symbol?: string;
  timeframe?: string;
  entryMode?: string;
  tickSizeOverride?: number;
  swingLeftBars?: number;
  swingRightBars?: number;
  minimumRiskReward?: number;
  telegramChatId?: string;
  notificationsEnabled?: boolean;
  notifyPatternDetected?: boolean;
  notifyConfirmed?: boolean;
  notifyEntry?: boolean;
  notifyTpSl?: boolean;
  optionsItmAlerts?: boolean;
  optionStrikeStep?: number;
};

export function buildIndiaCandlestickConfigUpsertBody(
  current: Record<string, unknown>,
  patch: Record<string, unknown>,
): IndiaCandlestickConfigUpsert {
  const merged = { ...current, ...patch };
  const body: IndiaCandlestickConfigUpsert = {};
  const keys: (keyof IndiaCandlestickConfigUpsert)[] = [
    'enabled',
    'instrumentKey',
    'symbol',
    'timeframe',
    'entryMode',
    'tickSizeOverride',
    'swingLeftBars',
    'swingRightBars',
    'minimumRiskReward',
    'telegramChatId',
    'notificationsEnabled',
    'notifyPatternDetected',
    'notifyConfirmed',
    'notifyEntry',
    'notifyTpSl',
    'optionsItmAlerts',
    'optionStrikeStep',
  ];
  for (const key of keys) {
    const v = merged[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && v.trim() === '' && key !== 'telegramChatId') continue;
    (body as Record<string, unknown>)[key] = v;
  }
  if (patch.enabled !== undefined) body.enabled = Boolean(patch.enabled);
  if (patch.notificationsEnabled !== undefined) {
    body.notificationsEnabled = Boolean(patch.notificationsEnabled);
  }
  if ('telegramChatId' in patch && typeof patch.telegramChatId === 'string') {
    body.telegramChatId = patch.telegramChatId.trim();
  }
  return body;
}