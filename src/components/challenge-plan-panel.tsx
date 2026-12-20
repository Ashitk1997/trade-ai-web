'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CHALLENGE_TIER_OPTIONS,
  challengeDayIndexFromStart,
  challengePlanTable,
  challengeRowForDay,
  challengeTierLabel,
  readChallengeStartDateIst,
  readChallengeTier,
  subscribeChallengePrefs,
  writeChallengePrefs,
  type ChallengeCapitalTier,
  type ChallengeLiveSnapshot,
} from '@/lib/challenge-plan';

type Props = {
  variant?: 'full' | 'compact' | 'chart';
  live?: ChallengeLiveSnapshot | null;
  showStartDate?: boolean;
  showTable?: boolean;
  /** When set (e.g. backtest From IST), used for day index instead of saved Day 1. */
  startDateIst?: string;
  onTierChange?: (tier: ChallengeCapitalTier) => void;
  onStartDateChange?: (date: string) => void;
  stopLossLabel?: string;
};

export function ChallengePlanPanel({
  variant = 'full',
  live,
  showStartDate = true,
  showTable = variant === 'full',
  startDateIst,
  onTierChange,
  onStartDateChange,
  stopLossLabel = '100-pip SL',
}: Props) {
  const [tier, setTier] = useState<ChallengeCapitalTier>(() => readChallengeTier());
  const [startDate, setStartDate] = useState(() => readChallengeStartDateIst());

  useEffect(() => subscribeChallengePrefs(() => {
    setTier(readChallengeTier());
    setStartDate(readChallengeStartDateIst());
  }), []);

  const challengeStart = startDateIst ?? startDate;
  const dayIndex = live?.dayIndex ?? challengeDayIndexFromStart(challengeStart);
  const activeTier = live?.tier ?? tier;
  const todayRow = live
    ? {
        lotSize: live.lotSize,
        dailyProfitTargetUsd: live.dailyProfitTargetUsd,
        targetBalanceUsd: live.targetBalanceUsd,
      }
    : challengeRowForDay(dayIndex, activeTier);
  const planRows = useMemo(() => challengePlanTable(activeTier), [activeTier]);
  const tierLabel = live?.tierLabel ?? challengeTierLabel(activeTier);

  function pickTier(next: ChallengeCapitalTier) {
    setTier(next);
    writeChallengePrefs({ tier: next });
    onTierChange?.(next);
  }

  function pickStart(next: string) {
    setStartDate(next);
    writeChallengePrefs({ startDateIst: next });
    onStartDateChange?.(next);
  }

  return (
    <section className={`challenge-plan-panel challenge-plan-${variant}`} aria-label="SMC challenge plan">
      <div className="challenge-plan-head">
        <div>
          <strong className="challenge-plan-title">{tierLabel} plan</strong>
          <span className="challenge-plan-sub">{stopLossLabel} · IST daily sheet · 20 days</span>
        </div>
        <label className="challenge-plan-tier">
          Capital
          <select
            value={activeTier}
            onChange={(e) => pickTier(e.target.value as ChallengeCapitalTier)}
          >
            {CHALLENGE_TIER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="challenge-plan-today">
        {showStartDate && (
          <label>
            Day 1 (IST)
            <input type="date" value={startDate} onChange={(e) => pickStart(e.target.value)} />
          </label>
        )}
        <p>
          <strong>Day {dayIndex}</strong>
          {' · '}
          Lot <strong>{todayRow.lotSize}</strong>
          {' · '}
          Daily target <strong>${todayRow.dailyProfitTargetUsd}</strong>
          {' · '}
          Plan balance target <strong>${todayRow.targetBalanceUsd}</strong>
        </p>
        {live ? (
          <p>
            Closed today <strong>${live.realizedUsdToday.toFixed(2)}</strong>
            {' · '}
            Plan balance <strong>${live.planBalanceUsd.toFixed(2)}</strong>
            {' · '}
            Opens today {live.opensToday}
            {live.blockReason ? (
              <>
                <br />
                <span className="challenge-plan-block">{live.blockReason}</span>
              </>
            ) : null}
          </p>
        ) : variant === 'chart' ? (
          <p className="challenge-plan-hint">
            <Link href="/forex/auto-trade">Auto-trade</Link>
            {' · '}
            <Link href="/forex/backtest">Backtest</Link>
            {' — start the robot for live P/L.'}
          </p>
        ) : (
          <p className="challenge-plan-hint">
            {showStartDate
              ? 'Capital tier syncs across Chart, Backtest, and Auto-trade.'
              : 'Day 1 = From (IST) below. Capital tier syncs across Chart, Backtest, and Auto-trade.'}
          </p>
        )}
      </div>
      {showTable ? (
        <div className="challenge-plan-table-wrap">
          <h4>{tierLabel} — daily sheet (IST)</h4>
          <table className="bt-sheet-table challenge-plan-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Lot</th>
                <th>Daily target ($)</th>
                <th>Plan balance ($)</th>
              </tr>
            </thead>
            <tbody>
              {planRows.map((row) => (
                <tr key={row.day} className={row.day === dayIndex ? 'active' : undefined}>
                  <td>{row.day}</td>
                  <td>{row.lotSize}</td>
                  <td>{row.dailyProfitTargetUsd}</td>
                  <td>{row.targetBalanceUsd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}