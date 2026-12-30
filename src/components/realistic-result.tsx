import { AlertTriangle } from 'lucide-react';

/** The backtest's trades followed on smaller candles, after the spread (API: strategies/realistic-exit.ts). */
export type RealisticSummary = {
  trades: number; wins: number; losses: number; winRate: number; profitFactor: number | null;
  netPoints: number; pnlUsd: number; pnlInr: number; maxDrawdownUsd: number;
};

const usd = (value: number) => `${value < 0 ? '-' : ''}$${Math.abs(value).toFixed(2)}`;
const tone = (value: number) => (value > 0 ? 'pos' : value < 0 ? 'neg' : '');
const pointsText = (value: number) => `${value > 0 ? '+' : ''}${Number(value.toFixed(Math.abs(value) >= 1 ? 2 : 5))}`;

/** Shown under the numbers of the original backtest. */
export function RealisticResult({ result, original, note }: { result?: RealisticSummary; original: { winRate: number; pnlUsd: number }; note?: string }) {
  if (!result) return null;
  return (
    <div className="bt-realistic">
      <h3>Realistic result</h3>
      <div className="bt-stats">
        <article><span>Total P/L</span><strong className={tone(result.pnlUsd)}>{usd(result.pnlUsd)}</strong><small>Original {usd(original.pnlUsd)}</small></article>
        <article><span>Win rate</span><strong>{result.winRate.toFixed(1)}%</strong><small>Original {original.winRate.toFixed(1)}%</small></article>
        <article><span>Points</span><strong className={tone(result.netPoints)}>{pointsText(result.netPoints)}</strong></article>
        <article><span>Profit factor</span><strong>{result.profitFactor === null ? '—' : result.profitFactor.toFixed(2)}</strong></article>
        <article><span>Wins / Losses</span><strong>{result.wins} / {result.losses}</strong></article>
        <article><span>Max drawdown</span><strong className="neg">{usd(result.maxDrawdownUsd)}</strong></article>
      </div>
      {note ? <p className="bt-note">{note}</p> : null}
    </div>
  );
}

export function DataWarning({ text }: { text?: string }) {
  return text ? <p className="bt-warning" role="status"><AlertTriangle size={14} aria-hidden /> {text}</p> : null;
}
