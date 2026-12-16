import type { StrategyId } from '@/hooks/use-strategy-chart';
import type { ChallengeCapitalTier } from '@/lib/challenge-plan';
import { normalizeSavedTimeframe } from '@/lib/trading-timeframes';

const SETUP_KEY = 'tradeai.strategySetup';
const CHART_MODE_KEY = 'tradeai.chartParamsMode';
const CHART_LOAD_MODE_KEY = 'tradeai.chartLoadMode';
const SETUP_EVENT = 'tradeai-strategy-setup';

export type ChartParamsMode = 'setup' | 'builtin';
export type ChartLoadMode = 'auto' | 'manual';

export type StoredStrategySetup = {
  version: 1;
  strategyId: StrategyId;
  symbol: string;
  timeframe: string;
  accountId: string;
  volume: string;
  /** Per-strategy saved parameter strings (includes SL/TP/trail). */
  byStrategy: Partial<Record<StrategyId, Record<string, string>>>;
  challengeTier?: ChallengeCapitalTier;
  challengeStartDateIst?: string;
  updatedAt: number;
};

function emptySetup(): StoredStrategySetup {
  return {
    version: 1,
    strategyId: 'GOLD_SCALP',
    symbol: 'XAUUSD',
    timeframe: '5',
    accountId: '',
    volume: '0.01',
    byStrategy: {},
    updatedAt: 0,
  };
}

function setupBody(setup: StoredStrategySetup): string {
  const { updatedAt: _t, ...body } = setup;
  return JSON.stringify(body);
}

export function recordsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function readChartParamsMode(): ChartParamsMode {
  if (typeof window === 'undefined') return 'setup';
  try {
    const raw = window.localStorage.getItem(CHART_MODE_KEY);
    return raw === 'builtin' ? 'builtin' : 'setup';
  } catch {
    return 'setup';
  }
}

export function writeChartParamsMode(mode: ChartParamsMode) {
  try {
    window.localStorage.setItem(CHART_MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function readChartLoadMode(): ChartLoadMode {
  if (typeof window === 'undefined') return 'manual';
  try {
    const raw = window.localStorage.getItem(CHART_LOAD_MODE_KEY);
    return raw === 'auto' ? 'auto' : 'manual';
  } catch {
    return 'manual';
  }
}

export function writeChartLoadMode(mode: ChartLoadMode) {
  try {
    window.localStorage.setItem(CHART_LOAD_MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function readStrategySetup(): StoredStrategySetup | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredStrategySetup;
    if (parsed?.version !== 1) return null;
    return parsed.timeframe ? { ...parsed, timeframe: normalizeSavedTimeframe(parsed.timeframe) } : parsed;
  } catch {
    return null;
  }
}

export function writeStrategySetup(
  patch: Partial<StoredStrategySetup> & {
    strategyId?: StrategyId;
    paramsForStrategy?: { id: StrategyId; params: Record<string, string> };
  },
  options?: { broadcast?: boolean },
) {
  if (typeof window === 'undefined') return false;
  try {
    const prev = readStrategySetup() ?? emptySetup();
    const next: StoredStrategySetup = {
      ...prev,
      ...patch,
      byStrategy: { ...prev.byStrategy, ...patch.byStrategy },
      updatedAt: prev.updatedAt,
    };
    if (patch.paramsForStrategy) {
      next.byStrategy[patch.paramsForStrategy.id] = { ...patch.paramsForStrategy.params };
      next.strategyId = patch.paramsForStrategy.id;
    }
    if (setupBody(next) === setupBody(prev)) return false;
    next.updatedAt = Date.now();
    window.localStorage.setItem(SETUP_KEY, JSON.stringify(next));
    if (options?.broadcast !== false) {
      window.dispatchEvent(new CustomEvent(SETUP_EVENT, { detail: { updatedAt: next.updatedAt } }));
    }
    return true;
  } catch {
    return false;
  }
}

export function subscribeStrategySetup(onChange: () => void) {
  if (typeof window === 'undefined') return () => undefined;
  const onCustom = () => onChange();
  const onStorage = (event: StorageEvent) => {
    if (event.key === SETUP_KEY) onChange();
  };
  window.addEventListener(SETUP_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SETUP_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function paramsForStrategyFromStore(
  strategyId: StrategyId,
  catalogDefaults: Record<string, number>,
): Record<string, string> {
  const stored = readStrategySetup();
  const base = Object.fromEntries(Object.entries(catalogDefaults).map(([k, v]) => [k, String(v)]));
  if (base.trailPeakLockPct === undefined) base.trailPeakLockPct = '50';
  const saved = stored?.byStrategy?.[strategyId];
  if (!saved) return base;
  return { ...base, ...saved };
}

/** Same merge as chart “My setup” vs “Strategy defaults”, returned as numbers for API payloads. */
export function effectiveNumericParamsForStrategy(
  strategyId: StrategyId,
  catalogDefaults: Record<string, number>,
): Record<string, number> {
  const mode = readChartParamsMode();
  const merged =
    mode === 'builtin'
      ? Object.fromEntries(Object.entries(catalogDefaults).map(([k, v]) => [k, String(v)]))
      : paramsForStrategyFromStore(strategyId, catalogDefaults);
  const numeric: Record<string, number> = {};
  for (const [key, value] of Object.entries(merged)) {
    const n = Number(value);
    if (Number.isFinite(n)) numeric[key] = n;
  }
  return numeric;
}
