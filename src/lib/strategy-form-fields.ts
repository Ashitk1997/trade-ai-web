export const STRATEGY_RISK_KEYS = [
  'stopLossPoints',
  'takeProfitPoints',
  'takeProfit2Points',
  'takeProfit3Points',
  'trailBufferPoints',
  'trailPeakLockPct',
] as const;

export const STRATEGY_RISK_LABELS: Record<string, string> = {
  stopLossPoints: 'Max SL (pts)',
  takeProfitPoints: 'Target 1 (pts)',
  takeProfit2Points: 'Target 2 (pts)',
  takeProfit3Points: 'Target 3 (pts)',
  trailBufferPoints: 'Trail buffer (pts)',
  trailPeakLockPct: 'Peak lock % (trail SL)',
};

export const TRAIL_AFTER_OPTIONS = [
  { value: '1', label: 'After TP1' },
  { value: '2', label: 'After TP2' },
  { value: '3', label: 'After TP3' },
] as const;

const HIDDEN_FROM_LOGIC = new Set<string>([...STRATEGY_RISK_KEYS, 'trailSlAfterTarget']);

export function strategyLogicParamKeys(allKeys: string[]): string[] {
  return allKeys.filter((key) => !HIDDEN_FROM_LOGIC.has(key));
}

export function autoProfileName(strategyLabel: string, symbol: string, timeframeLabel: string) {
  const sym = symbol.trim() || 'SYMBOL';
  return `${strategyLabel} · ${sym} · ${timeframeLabel}`;
}

export function formatStrategyParamLabel(key: string) {
  return key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).trim();
}
