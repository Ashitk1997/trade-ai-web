import { Fragment } from 'react';
import { datesText, moneyText, netText, periodText, YEAR_SORTS, yearTotal, type YearResult, type YearSort } from '@/lib/year-results';

const tone = (value: number) => (value > 0 ? 'yr-good' : value < 0 ? 'yr-bad' : '');

/**
 * Win rate and P&L of one strategy over the last year, on its card under All strategies. INR is India, USD is forex:
 * some strategies are in both. Nothing until the results are read.
 */
export function YearResultBox({ results, strategyId, currency }: {
  results: YearResult[] | null; strategyId: string; currency: YearResult['currency'];
}) {
  if (!results) return null;
  const rows = results.filter((row) => row.strategyId === strategyId && row.currency === currency);
  const [first] = rows;
  const total = rows.length > 1 ? yearTotal(rows) : null;
  if (!first) return <div className="yr-box"><p>No 1-year backtest for this strategy yet.</p></div>;
  return (
    <div className="yr-box">
      <table>
        <thead>
          <tr>
            <th scope="col" title={`Backtest ${datesText(first)}`}>{periodText(first)} · {first.timeframe}</th>
            <th scope="col">Win</th><th scope="col">P&amp;L</th><th scope="col">Trades</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Fragment key={`${row.market}-${row.timeframe}`}>
            <tr>
              <th scope="row">{row.market}</th>
              {row.trades ? (
                <>
                  <td>{Math.round(row.winRate)}%</td>
                  <td className={tone(row.net)}>{netText(row)}{moneyText(row) ? <small className={tone(row.money ?? 0)}>{moneyText(row)}</small> : null}</td>
                  <td>{row.trades.toLocaleString('en-IN')}</td>
                </>
              ) : <td colSpan={3}>No trades</td>}
            </tr>
            {row.trades && row.realistic ? (
              <tr title="The same trades followed on smaller candles, after the spread">
                <th scope="row">Realistic</th>
                <td>{Math.round(row.realistic.winRate)}%</td>
                <td className={tone(row.realistic.net)}>{netText({ ...row, net: row.realistic.net })}{row.realistic.money === undefined ? null : <small className={tone(row.realistic.money)}>{moneyText({ money: row.realistic.money, currency })}</small>}</td>
                <td>{row.realistic.trades.toLocaleString('en-IN')}</td>
              </tr>
            ) : null}
            </Fragment>
          ))}
          {total ? (
            <tr className="yr-all">
              <th scope="row">All</th>
              <td>{Math.round(total.winRate)}%</td>
              <td className={tone(total.money ?? 0)}>{moneyText({ ...total, currency }) || '—'}</td>
              <td>{total.trades.toLocaleString('en-IN')}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** The order of the strategy cards. */
export function YearSortSelect({ value, onChange }: { value: YearSort; onChange: (value: YearSort) => void }) {
  return (
    <label className="yr-sort">
      Sort
      <select value={value} onChange={(event) => onChange(event.target.value as YearSort)}>
        {YEAR_SORTS.map((sort) => <option key={sort.value} value={sort.value}>{sort.label}</option>)}
      </select>
    </label>
  );
}
