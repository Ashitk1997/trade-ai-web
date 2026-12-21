'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CandlestickChart,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  CreditCard,
  MoreHorizontal,
  Radio,
  Sparkles,
  WalletCards,
  X,
  Activity,
  ArrowLeftRight,
  History,
  LogOut,
} from 'lucide-react';

async function signOut() {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  window.location.assign('/login');
}

const primaryTabs = [
  { href: '/', label: 'Home', icon: LayoutDashboard, match: (p: string) => p === '/' },
  { href: '/forex/positions', label: 'Positions', icon: Activity, match: (p: string) => p.startsWith('/forex/positions') },
  { href: '/brokers/accounts', label: 'Accounts', icon: WalletCards, match: (p: string) => p.startsWith('/brokers') },
  { href: '/forex/auto-trade', label: 'Auto', icon: Sparkles, match: (p: string) => p.startsWith('/forex/auto-trade') },
  { href: '/forex/chart', label: 'Chart', icon: CandlestickChart, match: (p: string) => p.startsWith('/forex/chart') },
] as const;

const moreLinks = [
  { href: '/forex/trade', label: 'Multi trade', icon: ArrowLeftRight },
  { href: '/forex/fusion-agent', label: 'Fusion agent', icon: Sparkles },
  { href: '/forex/strategies', label: 'Forex strategies', icon: Gauge },
  { href: '/forex/reports', label: 'Reports', icon: Activity },
  { href: '/forex/trade-history', label: 'History', icon: History },
  { href: '/forex/backtest', label: 'Backtest', icon: FlaskConical },
  { href: '/forex/telegram-auto-trade', label: 'Telegram auto trade', icon: Radio },
  { href: '/indian/strategies', label: 'Indian strategies', icon: CandlestickChart },
  { href: '/indian/auto-trade', label: 'Indian auto trade', icon: CandlestickChart },
  { href: '/indian/positions', label: 'Indian positions', icon: CandlestickChart },
  { href: '/billing', label: 'Billing', icon: CreditCard },
] as const;

export function MobileNav() {
  const pathname = usePathname() ?? '/';
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = moreLinks.some((l) => pathname === l.href || pathname.startsWith(`${l.href}/`));

  useEffect(() => {
    if (!moreOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [moreOpen]);

  return (
    <>
      <nav className="mobile-tab-bar" aria-label="Mobile navigation">
        {primaryTabs.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link key={href} href={href} className={`mobile-tab-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
              <span>{label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`mobile-tab-item${moreActive ? ' active' : ''}`}
          aria-expanded={moreOpen}
          aria-label="More screens"
          onClick={() => setMoreOpen(true)}
        >
          <MoreHorizontal size={20} />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <>
          <button type="button" className="mobile-more-backdrop" aria-label="Close menu" onClick={() => setMoreOpen(false)} />
          <div className="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="More navigation">
            <header className="mobile-more-head">
              <strong>Navigate</strong>
              <button type="button" className="icon-button" aria-label="Close menu" onClick={() => setMoreOpen(false)}>
                <X size={18} />
              </button>
            </header>
            <ul className="mobile-more-list">
              {moreLinks.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <li key={href}>
                    <Link href={href} className={active ? 'active' : ''} onClick={() => setMoreOpen(false)}>
                      <Icon size={18} />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="mobile-more-signout"
              onClick={() => void signOut()}
              aria-label="Sign out"
            >
              <LogOut size={18} />
              Sign out
            </button>
          </div>
        </>
      )}
    </>
  );
}
