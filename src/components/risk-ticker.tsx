import { ShieldAlert } from 'lucide-react';
import { RISK_DISCLOSURE } from '@/lib/risk-disclosure';

/** SEBI risk disclosure moving right to left at the top. Pauses on hover; still for users who reduce motion. */
export function RiskTicker({ lang = 'en', sticky = false }: { lang?: 'en' | 'mr' | 'hi'; sticky?: boolean }) {
  const { label, items } = RISK_DISCLOSURE[lang];
  return (
    <div className={sticky ? 'risk-ticker risk-ticker-sticky' : 'risk-ticker'} role="note" aria-label={label} lang={lang}>
      <span className="risk-ticker-label"><ShieldAlert size={13} aria-hidden /> {label}</span>
      <div className="risk-ticker-window">
        <p className="risk-ticker-track">
          {items.map((item) => <span key={item}>{item}</span>)}
        </p>
      </div>
    </div>
  );
}
