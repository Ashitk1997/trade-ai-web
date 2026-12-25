/** A strategy as the add forms need it (alerts and auto trade send the same fields). */
export type PickableStrategy = {
  id: string; name: string; side: string; summary?: string;
  timeframes?: number[]; evenLots?: boolean; /** Sells in thirds: lots are 3, 6, 9… */ threeParts?: boolean; defaultSlBuffer?: number; expiryDayOnly?: string[];
  /** Auto trade only: entry end times to choose from (the first is the default). */
  entryUntil?: string[];
  /** Its stop does not come from a pattern, so the SL buffer is not used. */
  noSlBuffer?: boolean;
  /** The opposite call closes the open trade and buys the other side. */
  reverses?: boolean;
  /** Auto trade only, not in India alerts. */
  tradeOnly?: boolean;
  /** Needs a plan feature this user does not have. */
  locked?: boolean;
  feature?: string;
};
/** One index chosen when adding, with its lots and SL buffer (undefined: each strategy's own). */
export type IndexPick = { underlying: string; lots: number; slBufferPoints?: number };
/** One strategy chosen when adding, with its timeframe (and entry end time, when it has one). */
export type StrategyPick = { strategy: PickableStrategy; timeframe: number; entryUntil?: string };
/** One row to add: a strategy on an index. */
export type Combo = {
  label: string; strategyId: string; underlying: string; timeframe: number; lots: number; slBufferPoints: number;
  /** Lots were raised to an even number (half is sold at TP1) or to a multiple of 3 (sold in thirds). */
  lotsRaised: boolean;
  entryUntil?: string;
  /** Auto trade only, not in India alerts. */
  tradeOnly?: boolean;
};

/** 15 minutes when the strategy allows it, else its first timeframe. */
export const defaultTimeframe = (strategy: PickableStrategy, all: number[]) => {
  const allowed = strategy.timeframes?.length ? strategy.timeframes : all;
  return allowed.includes(15) ? 15 : allowed[0];
};

/** The ticked strategies of a StrategyPicker (strat_ID, tf_ID, until_ID), in list order. */
export function readStrategyPicks(form: FormData, strategies: PickableStrategy[]): StrategyPick[] {
  return strategies
    .filter((strategy) => !strategy.locked && form.get(`strat_${strategy.id}`) === 'on')
    .map((strategy) => {
      const until = form.get(`until_${strategy.id}`);
      return { strategy, timeframe: Number(form.get(`tf_${strategy.id}`)), ...(strategy.entryUntil?.length ? { entryUntil: String(until ?? strategy.entryUntil[0]) } : {}) };
    });
}

/** The ticked indices of an IndexPicker (pick_X, lots_X, sl_X), in its order. An empty SL buffer means the default. */
export function readIndexPicks(form: FormData, underlyings: string[]): IndexPick[] {
  return underlyings
    .filter((underlying) => form.get(`pick_${underlying}`) === 'on')
    .map((underlying) => {
      const sl = String(form.get(`sl_${underlying}`) ?? '').trim();
      return { underlying, lots: Number(form.get(`lots_${underlying}`) ?? 1), ...(sl ? { slBufferPoints: Number(sl) } : {}) };
    });
}

/** Lots must be a multiple of this: 2 when half is sold at TP1, 3 when it sells in thirds. */
export const lotStep = (strategy: Pick<PickableStrategy, 'evenLots' | 'threeParts'>) => (strategy.threeParts ? 3 : strategy.evenLots ? 2 : 1);

/** Every strategy on every index. Lots go up to the next number the strategy can sell in its parts. */
export function combos(strategies: StrategyPick[], indices: IndexPick[]): Combo[] {
  return strategies.flatMap(({ strategy, timeframe, entryUntil }) => indices.map((pick) => {
    const lots = Math.ceil(pick.lots / lotStep(strategy)) * lotStep(strategy);
    return {
      label: strategies.length > 1 ? `${strategy.name} · ${pick.underlying}` : pick.underlying,
      strategyId: strategy.id, underlying: pick.underlying, timeframe,
      lots,
      slBufferPoints: strategy.noSlBuffer ? 0 : pick.slBufferPoints ?? strategy.defaultSlBuffer ?? 0,
      lotsRaised: lots !== pick.lots,
      ...(entryUntil ? { entryUntil } : {}),
      ...(strategy.tradeOnly ? { tradeOnly: true } : {}),
    };
  }));
}

/** Why the form cannot be sent yet, or ''. */
export function picksProblem(strategies: StrategyPick[], indices: IndexPick[]): string {
  if (!strategies.length) return 'Tick at least one strategy.';
  if (!indices.length) return 'Tick at least one index.';
  return '';
}

/** Says which rows got more lots. */
export function raisedNote(rows: Combo[]): string {
  const raised = rows.filter((row) => row.lotsRaised);
  return raised.length
    ? `${raised.map((row) => `${row.label}: ${row.lots} lots`).join(', ')} (raised, because these strategies sell in 2 or 3 equal parts).`
    : '';
}

/**
 * Adds the rows one request each, so a row that is already there does not stop the others.
 * Returns the message to show: what was added, and why any row was not.
 */
export async function addForEach(rows: Combo[], send: (row: Combo) => Promise<unknown>, label = '') {
  const added: string[] = [];
  const failed: string[] = [];
  for (const row of rows) {
    try {
      await send(row);
      added.push(row.label);
    } catch (error) {
      failed.push(`${label ? `${label} · ` : ''}${row.label}: ${error instanceof Error ? error.message : 'Request failed.'}`);
    }
  }
  return {
    notice: added.length ? `${label || 'Added'}${label ? ' added' : ''} for ${added.join(', ')}.` : '',
    error: failed.join(' '),
  };
}

/** Several results in one message. */
export function joinResults(...results: Array<{ notice: string; error: string }>) {
  return {
    notice: results.map((r) => r.notice).filter(Boolean).join(' '),
    error: results.map((r) => r.error).filter(Boolean).join(' '),
  };
}

/** The fields both APIs take for a row. */
export const rowBody = (row: Combo) => ({
  strategyId: row.strategyId, underlying: row.underlying, timeframe: row.timeframe, lots: row.lots, slBufferPoints: row.slBufferPoints,
  ...(row.entryUntil ? { entryUntil: row.entryUntil } : {}),
});
