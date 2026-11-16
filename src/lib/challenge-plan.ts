import { readStrategySetup, subscribeStrategySetup, writeStrategySetup } from '@/lib/strategy-config-store';

export type ChallengeCapitalTier = '100_1000' | '500_5000' | '1000_10000';

export type ChallengeDayRow = {
  day: number;
  dailyProfitTargetUsd: number;
  targetBalanceUsd: number;
  lotSize: number;
};

export const CHALLENGE_TIER_OPTIONS: ReadonlyArray<{ id: ChallengeCapitalTier; label: string }> = [
  { id: '100_1000', label: '$100 → $1000' },
  { id: '500_5000', label: '$500 → $5000' },
  { id: '1000_10000', label: '$1000 → $10000' },
];

const BASE_1000: readonly ChallengeDayRow[] = [
  { day: 1, dailyProfitTargetUsd: 20, targetBalanceUsd: 120, lotSize: 0.01 },
  { day: 2, dailyProfitTargetUsd: 30, targetBalanceUsd: 150, lotSize: 0.01 },
  { day: 3, dailyProfitTargetUsd: 40, targetBalanceUsd: 190, lotSize: 0.01 },
  { day: 4, dailyProfitTargetUsd: 50, targetBalanceUsd: 240, lotSize: 0.01 },
  { day: 5, dailyProfitTargetUsd: 60, targetBalanceUsd: 300, lotSize: 0.02 },
  { day: 6, dailyProfitTargetUsd: 70, targetBalanceUsd: 370, lotSize: 0.02 },
  { day: 7, dailyProfitTargetUsd: 80, targetBalanceUsd: 450, lotSize: 0.02 },
  { day: 8, dailyProfitTargetUsd: 90, targetBalanceUsd: 540, lotSize: 0.03 },
  { day: 9, dailyProfitTargetUsd: 100, targetBalanceUsd: 640, lotSize: 0.03 },
  { day: 10, dailyProfitTargetUsd: 110, targetBalanceUsd: 750, lotSize: 0.04 },
  { day: 11, dailyProfitTargetUsd: 120, targetBalanceUsd: 870, lotSize: 0.04 },
  { day: 12, dailyProfitTargetUsd: 130, targetBalanceUsd: 1000, lotSize: 0.05 },
  { day: 13, dailyProfitTargetUsd: 140, targetBalanceUsd: 1140, lotSize: 0.05 },
  { day: 14, dailyProfitTargetUsd: 150, targetBalanceUsd: 1290, lotSize: 0.06 },
  { day: 15, dailyProfitTargetUsd: 160, targetBalanceUsd: 1450, lotSize: 0.06 },
  { day: 16, dailyProfitTargetUsd: 170, targetBalanceUsd: 1620, lotSize: 0.07 },
  { day: 17, dailyProfitTargetUsd: 180, targetBalanceUsd: 1800, lotSize: 0.07 },
  { day: 18, dailyProfitTargetUsd: 190, targetBalanceUsd: 1990, lotSize: 0.08 },
  { day: 19, dailyProfitTargetUsd: 200, targetBalanceUsd: 2190, lotSize: 0.08 },
  { day: 20, dailyProfitTargetUsd: 210, targetBalanceUsd: 2400, lotSize: 0.1 },
];

function roundLot(value: number): number {
  return Math.round(value * 100) / 100;
}

function scalePlan(startBalance: number, scale: number): ChallengeDayRow[] {
  const baseStart = 100;
  return BASE_1000.map((row) => ({
    day: row.day,
    dailyProfitTargetUsd: row.dailyProfitTargetUsd * scale,
    targetBalanceUsd: startBalance + (row.targetBalanceUsd - baseStart) * scale,
    lotSize: roundLot(row.lotSize * scale),
  }));
}

const PLANS: Record<ChallengeCapitalTier, { label: string; rows: ChallengeDayRow[] }> = {
  '100_1000': { label: '$100→$1000', rows: [...BASE_1000] },
  '500_5000': { label: '$500→$5000', rows: scalePlan(500, 5) },
  '1000_10000': { label: '$1000→$10000', rows: scalePlan(1000, 10) },
};

export function resolveChallengeTier(raw?: string | null): ChallengeCapitalTier {
  if (raw === '500_5000') return '500_5000';
  if (raw === '1000_10000') return '1000_10000';
  return '100_1000';
}

export function challengeTierLabel(tier: ChallengeCapitalTier): string {
  return PLANS[tier].label;
}

export function challengePlanTable(tier: ChallengeCapitalTier): ChallengeDayRow[] {
  return PLANS[tier].rows;
}

export function challengeRowForDay(dayIndex: number, tier: ChallengeCapitalTier): ChallengeDayRow {
  const rows = challengePlanTable(tier);
  return rows.find((row) => row.day === dayIndex) ?? rows[rows.length - 1]!;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istTodayCalendar(): string {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function challengeDayIndexFromStart(startDateIst: string, now = new Date()): number {
  const startMs = new Date(`${startDateIst}T00:00:00+05:30`).getTime();
  if (!Number.isFinite(startMs)) return 1;
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  const todayMs = new Date(`${y}-${m}-${d}T00:00:00+05:30`).getTime();
  const diffDays = Math.floor((todayMs - startMs) / 86_400_000);
  return Math.min(20, Math.max(1, diffDays + 1));
}

export function readChallengeTier(): ChallengeCapitalTier {
  return resolveChallengeTier(readStrategySetup()?.challengeTier);
}

export function readChallengeStartDateIst(): string {
  return readStrategySetup()?.challengeStartDateIst?.trim() || istTodayCalendar();
}

export function writeChallengePrefs(patch: { tier?: ChallengeCapitalTier; startDateIst?: string }) {
  writeStrategySetup({
    ...(patch.tier ? { challengeTier: patch.tier } : {}),
    ...(patch.startDateIst ? { challengeStartDateIst: patch.startDateIst } : {}),
  });
}

export function subscribeChallengePrefs(onChange: () => void) {
  return subscribeStrategySetup(onChange);
}

export type ChallengeLiveSnapshot = {
  tier?: ChallengeCapitalTier;
  tierLabel?: string;
  dayIndex: number;
  dailyProfitTargetUsd: number;
  targetBalanceUsd: number;
  lotSize: number;
  opensToday: number;
  realizedUsdToday: number;
  planBalanceUsd: number;
  blockReason?: string;
};