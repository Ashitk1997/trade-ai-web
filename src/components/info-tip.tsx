'use client';

import { Info } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { INFO_TIP_LABEL, fieldHelp, type FieldHelpKey } from '@/lib/field-help';
import { useAppLanguage } from './app-language';

const WIDTH = 300;

/**
 * Small ⓘ icon: hover, focus or tap shows what the field does, in the app language.
 * Safe inside a <label>: a click never toggles the field it sits next to.
 */
export function InfoTip({ k }: { k: FieldHelpKey }) {
  const { lang } = useAppLanguage();
  const id = useId();
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const [pinned, setPinned] = useState(false);

  const show = useCallback(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - WIDTH / 2), window.innerWidth - WIDTH - 8);
    const above = r.top > window.innerHeight / 2;
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, above });
  }, []);
  const hide = useCallback(() => {
    setPinned(false);
    setPos(null);
  }, []);

  useEffect(() => {
    if (!pos) return;
    const onScroll = () => hide();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) hide();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [pos, hide]);

  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pinned) hide();
    else {
      setPinned(true);
      show();
    }
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="info-tip"
        aria-label={INFO_TIP_LABEL[lang]}
        aria-describedby={pos ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={() => {
          if (!pinned) setPos(null);
        }}
        onFocus={show}
        onBlur={hide}
        onClick={onClick}
      >
        <Info size={13} aria-hidden />
      </button>
      {pos
        ? createPortal(
            <div
              id={id}
              role="tooltip"
              lang={lang}
              className={`info-tip-pop${pos.above ? ' is-above' : ''}`}
              style={{ top: pos.top, left: pos.left, width: WIDTH }}
            >
              {fieldHelp(k, lang)}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
