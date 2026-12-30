'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export type Sort<K extends string> = { key: K; down: boolean };
/** undefined: nothing to compare (no trades, no value); such rows stay at the end in both directions. */
export type SortValue = string | number | undefined;

/** Rows by one column. Equal rows keep their order. */
export function sortRows<T>(rows: T[], value: (row: T) => SortValue, down: boolean): T[] {
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
    if (x === y) return 0;
    const order = typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : x < y ? -1 : 1;
    return down ? -order : order;
  });
}

/** A clickable column header. First click: highest first (`text`: A to Z); the next click turns it around. */
export function SortTh<K extends string>({ id, label, sort, onSort, text = false }: {
  id: K; label: string; sort: Sort<K>; onSort: (sort: Sort<K>) => void; text?: boolean;
}) {
  const on = sort.key === id;
  const Icon = !on ? ArrowUpDown : sort.down ? ArrowDown : ArrowUp;
  return (
    <th aria-sort={on ? (sort.down ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className={on ? 'sort-th sort-th-on' : 'sort-th'} onClick={() => onSort({ key: id, down: on ? !sort.down : !text })}>
        {label} <Icon size={12} aria-hidden />
      </button>
    </th>
  );
}
