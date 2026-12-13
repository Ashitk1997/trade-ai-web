'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

export type GroupOption = { chatId: string; title: string; enabled?: boolean };

/**
 * Searchable multi-select dropdown for Telegram groups (scales to many groups).
 * Empty selection is shown with `emptyLabel` (e.g. "All groups").
 */
export function GroupMultiSelect({
  options,
  value,
  onChange,
  emptyLabel = 'All groups',
  disabled,
}: {
  options: GroupOption[];
  value: string[];
  onChange: (next: string[]) => void;
  emptyLabel?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [listeningOnly, setListeningOnly] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    searchRef.current?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selected = useMemo(() => new Set(value), [value]);
  const titleOf = (id: string) => options.find((o) => o.chatId === id)?.title ?? id;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .filter((o) => !listeningOnly || o.enabled)
      .filter((o) => !q || o.title.toLowerCase().includes(q) || o.chatId.includes(q))
      .sort((a, b) => Number(selected.has(b.chatId)) - Number(selected.has(a.chatId)));
  }, [options, query, listeningOnly, selected]);

  function toggle(id: string) {
    onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  const summary =
    value.length === 0 ? emptyLabel : value.length === 1 ? titleOf(value[0]!) : `${value.length} groups selected`;

  return (
    <div className="gms" ref={rootRef}>
      <button
        type="button"
        className="gms-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="gms-summary">{summary}</span>
        <ChevronDown size={14} />
      </button>

      {open ? (
        <div className="gms-panel" role="listbox" aria-multiselectable="true">
          <div className="gms-search">
            <Search size={13} />
            <input
              ref={searchRef}
              value={query}
              placeholder={`Search ${options.length} groups…`}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="gms-tools">
            <label className="lab-inline-check">
              <input type="checkbox" checked={listeningOnly} onChange={(e) => setListeningOnly(e.target.checked)} />
              <span>Listening only</span>
            </label>
            <span className="gms-tool-btns">
              <button
                type="button"
                className="gms-link"
                disabled={filtered.length === 0}
                onClick={() => onChange([...new Set([...value, ...filtered.map((o) => o.chatId)])])}
              >
                Select shown
              </button>
              <button type="button" className="gms-link" disabled={value.length === 0} onClick={() => onChange([])}>
                Clear
              </button>
            </span>
          </div>
          <ul className="gms-list">
            {options.length === 0 ? <li className="gms-empty">Sync groups from Telegram first.</li> : null}
            {options.length > 0 && filtered.length === 0 ? <li className="gms-empty">No group matches.</li> : null}
            {filtered.map((o) => (
              <li key={o.chatId}>
                <label className="gms-option">
                  <input type="checkbox" checked={selected.has(o.chatId)} onChange={() => toggle(o.chatId)} />
                  <span className="gms-option-title">{o.title}</span>
                  {o.enabled ? <small className="gms-badge">listening</small> : null}
                </label>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {value.length > 0 ? (
        <div className="gms-chips">
          {value.map((id) => (
            <span key={id} className="gms-chip">
              {titleOf(id)}
              <button type="button" aria-label={`Remove ${titleOf(id)}`} disabled={disabled} onClick={() => toggle(id)}>
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
