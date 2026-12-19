'use client';

import Link from 'next/link';
import {
  ArrowRight, BarChart3, Bell, Check, Clock, Crosshair, FlaskConical, Layers, Plug, ShieldCheck, Smartphone, Sparkles, TrendingUp,
} from 'lucide-react';
import type { IndiaOffer, Overview } from '@/lib/india-auto-trade';
import { IndiaBacktestSection } from './india-backtest-section';

const BILLING = '/billing?feature=india_auto_trade';

const STEPS = [
  { icon: Plug, title: 'Connect Dhan', text: 'Paste your Dhan access token. The free Dhan plan is enough; live prices come from our feed.' },
  { icon: Layers, title: 'Pick strategies', text: 'Choose a strategy, index, timeframe and lots. Add an optional trailing stop loss.' },
  { icon: Crosshair, title: 'The engine trades', text: 'When the index reaches the entry, the ATM option is bought. SL, target and the 3:15 exit are handled for you.' },
];

const FEATURES = [
  { icon: ShieldCheck, title: 'Paper trading first', text: 'No real orders are placed. See the results before you risk money.' },
  { icon: TrendingUp, title: 'Optional trailing SL', text: 'Lock in profit as the index moves your way, per strategy.' },
  { icon: FlaskConical, title: 'Same rules in backtest', text: 'The backtest uses exactly the rules of live trading.' },
  { icon: Clock, title: 'Closed by 3:15 PM', text: 'No position is carried overnight.' },
  { icon: Bell, title: 'Alerts', text: 'A phone notification for every entry and exit, with the result.' },
  { icon: Smartphone, title: 'Web and app', text: 'Follow every trade live on the website and in the mobile app.' },
];

export function IndiaPreview({ data, loadError }: { data: Overview; loadError: string }) {
  const { offer } = data;
  const offers = [offer?.addon, offer?.plan].filter((one): one is IndiaOffer => Boolean(one));
  // A running forex plan makes the add-on the right choice; without one, the India plan.
  const recommended = offer?.hasPaidPlan ? offer.addon?.id : offer?.plan?.id ?? offer?.addon?.id;

  return (
    <div className="ia-page">
      {loadError ? <p className="form-error">{loadError} Showing the last known data.</p> : null}

      <section className="ia-hero ia-hero-xl">
        <div className="ia-hero-glow" aria-hidden />
        <div className="ia-hero-split">
          <div>
            <span className="ia-kicker"><Sparkles size={12} /> New · India index options</span>
            <h1>Auto trade NIFTY, BANKNIFTY and SENSEX options</h1>
            <p>
              Tested strategies find the setup on the index chart. The engine buys the at-the-money option of the nearest expiry, manages
              the stop loss and target, and closes everything by 3:15 PM.
            </p>
            <div className="ia-row ia-hero-cta">
              <a className="ia-btn ia-btn-primary ia-btn-lg" href="#india-plans">See plans <ArrowRight size={15} /></a>
              <a className="ia-btn ia-btn-lg" href="#india-backtest"><FlaskConical size={15} /> Run a free backtest</a>
            </div>
          </div>
          <div className="ia-hero-mock" aria-hidden>
            <div className="ia-mock-head"><span className="ia-dot ia-dot-live" /> Live paper trade</div>
            <strong>15m Range + PDH/PDL</strong>
            <span className="ia-muted">NIFTY · 5m · BUY CE</span>
            <div className="ia-mock-pnl">+₹4,820</div>
            <div className="ia-levels">
              <div className="ia-levels-track">
                <span className="ia-levels-fill ia-levels-up" style={{ left: '17%', width: '41%' }} />
                <span className="ia-levels-entry" style={{ left: '17%' }} />
                <span className="ia-levels-now" style={{ left: '58%' }} />
              </div>
              <div className="ia-levels-labels"><span>SL</span><span>Entry</span><span>TP 1:5</span></div>
            </div>
          </div>
        </div>
        <div className="ia-hero-facts">
          <div><strong>{data.options.strategies.length}</strong><span>strategies</span></div>
          <div><strong>{data.options.underlyings.length}</strong><span>indices</span></div>
          <div><strong>ATM</strong><span>options, nearest expiry</span></div>
          <div><strong>1 year</strong><span>free backtest per run</span></div>
        </div>
      </section>

      <section className="ia-section">
        <h2 className="ia-section-title">How it works</h2>
        <div className="ia-steps-grid">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="ia-step">
              <span className="ia-step-no">{i + 1}</span>
              <Icon size={20} />
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="ia-section">
        <h2 className="ia-section-title">Strategies included</h2>
        <div className="ia-strats ia-strats-preview">
          {data.options.strategies.map((s) => (
            <article key={s.id} className="ia-strat">
              <header>
                <div>
                  <strong>{s.name}</strong>
                  <span>{(s.timeframes ?? data.options.timeframes).map((t) => `${t}m`).join(' · ')}</span>
                </div>
                <span className={`ia-side ${s.side === 'BUY' ? 'ia-side-ce' : s.side === 'SELL' ? 'ia-side-pe' : 'ia-side-both'}`}>
                  {s.side === 'BUY' ? 'CE' : s.side === 'SELL' ? 'PE' : 'CE + PE'}
                </span>
              </header>
              {s.summary ? <p className="ia-strat-text">{s.summary}</p> : null}
              {s.expiryDayOnly?.length ? <div className="ia-tags"><span>{s.expiryDayOnly.join(', ')}: expiry day only</span></div> : null}
            </article>
          ))}
        </div>
      </section>

      <section className="ia-section">
        <h2 className="ia-section-title">Built for safety and control</h2>
        <div className="ia-features">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="ia-feature">
              <span className="ia-feature-icon"><Icon size={16} /></span>
              <div><strong>{title}</strong><p>{text}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="ia-section" id="india-plans">
        <h2 className="ia-section-title">Plans</h2>
        {offers.length === 0 ? (
          <div className="ia-plan ia-plan-soon">
            <BarChart3 size={22} />
            <strong>Plans open soon</strong>
            <p>India auto trade is not on sale yet. Run a free backtest below to see how the strategies did.</p>
          </div>
        ) : (
          <div className="ia-plans">
            {offers.map((one) => (
              <div key={one.id} className={`ia-plan ${one.id === recommended ? 'ia-plan-best' : ''}`}>
                {one.id === recommended ? <span className="ia-plan-flag">Recommended for you</span> : null}
                <strong>{one.name}</strong>
                <p className="ia-muted">{one.id === offer?.addon?.id ? 'On top of your forex plan' : 'India only, no forex'}</p>
                <div className="ia-price">₹{one.priceMonthlyInr.toLocaleString('en-IN')}<span>/ month</span></div>
                <ul>{one.features.map((f) => <li key={f}><Check size={13} /> {f}</li>)}</ul>
                <Link className={`ia-btn ia-btn-lg ${one.id === recommended ? 'ia-btn-primary' : ''}`} href={BILLING}>
                  Buy {one.id === offer?.addon?.id ? 'add-on' : 'plan'} <ArrowRight size={15} />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <IndiaBacktestSection data={data} />

      <p className="ia-disclaimer">
        Paper trading only: no real orders are placed. Backtest results use past prices and do not promise future profit. Options trading
        carries risk.
      </p>
    </div>
  );
}
