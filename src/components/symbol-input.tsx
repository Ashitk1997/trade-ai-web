'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';
import { symbolDisabledNote, useSymbolAccess } from '@/lib/symbols';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'list'> & {
  /** Controlled value. Leave out and use defaultValue for an uncontrolled field (e.g. save on blur). */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Show the "disabled symbol" note under the field. Default true. */
  showNote?: boolean;
};

/**
 * Symbol field: a dropdown of the symbols that are on for this user, and free text for any other
 * broker symbol (e.g. XAUUSDm, case kept). Disabled symbols are not offered; typing one shows a note.
 */
export function SymbolInput({ value, defaultValue, onValueChange, showNote = true, ...rest }: Props) {
  const listId = useId();
  const access = useSymbolAccess();
  const [inner, setInner] = useState(defaultValue ?? '');
  const current = value ?? inner;
  const note = showNote ? symbolDisabledNote(current, access.symbols) : null;
  return (
    <>
      <input
        {...rest}
        {...(value !== undefined ? { value } : { defaultValue })}
        list={listId}
        maxLength={rest.maxLength ?? 32}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          if (value === undefined) setInner(event.target.value);
          onValueChange?.(event.target.value);
        }}
      />
      <datalist id={listId}>
        {access.enabled.map((symbol) => (
          <option key={symbol} value={symbol} />
        ))}
      </datalist>
      {note ? <small className="symbol-input-note" role="alert">{note}</small> : null}
    </>
  );
}
