import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  BrainCircuit,
  CandlestickChart,
  Check,
  ChevronDown,
  CreditCard,
  FlaskConical,
  Gauge,
  Globe2,
  Layers,
  LineChart,
  Lock,
  Menu,
  Newspaper,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { NexusAnimatedLogo } from '@/components/nexus-animated-logo';
import {
  formatRupees,
  planHasFeature,
  type PublicCatalog,
  type PublicPlan,
} from '@/lib/public-catalog';
import { LANG_OPTIONS, MARKETING_COPY, type FeatureKey, type Lang, type MarketingCopy } from './marketing-copy';
import styles from './marketing.module.css';

/** Strategy names from the strategy catalog (trade-ai-api/src/strategies/strategy-catalog.ts). */
const STRATEGIES = [
  'AI Momentum',
  'EMA Cross',
  'RSI Reversion',
  'EMA 20/50 → 200',
  'Liquidity Sweep',
  'MSM Scalp',
  'SRR Scalp',
  'Sideways + Breakout Pro V3',
  'ICT Silver Bullet',
  'Volatility Breakout + ATR',
  'Gold Scalping (M5 · H1 · 2× H4)',
  'Gold Scalp Sweep',
  'SMC Gold Challenge',
  'SMC Gold Pro',
  'Range Trading (XAUUSD M5)',
  'M15 Breakout Retest (Fib)',
  'PDH/PDL Liquidity Sweep + FVG',
  'XAUUSD Session Breakout PRO',
  'XAUUSD Smart S/R Breakout Pro',
  'MTF Trend Following',
  'XAUUSD MRPC Scalp',
  'XAUUSD MRPC Swing (H1 · H4)',
];

const CANDLE_PATTERNS = ['Bullish Engulfing', 'Morning Star', 'Hammer', 'Bearish Engulfing', 'Evening Star', 'Shooting Star'];

const FEATURE_ICONS: Array<[FeatureKey, React.ReactNode]> = [
  ['auto', <Bot key="auto" size={22} />],
  ['fusion', <BrainCircuit key="fusion" size={22} />],
  ['telegram', <Radio key="telegram" size={22} />],
  ['candle', <CandlestickChart key="candle" size={22} />],
  ['risk', <ShieldCheck key="risk" size={22} />],
  ['multi', <Layers key="multi" size={22} />],
  ['intel', <Newspaper key="intel" size={22} />],
  ['research', <FlaskConical key="research" size={22} />],
  ['alerts', <Bell key="alerts" size={22} />],
];

const HIGHLIGHT_ICONS = [
  <Target key="0" size={18} />,
  <Workflow key="1" size={18} />,
  <Globe2 key="2" size={18} />,
  <Smartphone key="3" size={18} />,
  <Lock key="4" size={18} />,
  <Zap key="5" size={18} />,
];

/** Fills {strategies} / {patterns} in feature bullet points. */
const fill = (text: string) =>
  text.replace('{strategies}', String(STRATEGIES.length)).replace('{patterns}', CANDLE_PATTERNS.join(', '));

function planPeriod(plan: PublicPlan, t: MarketingCopy) {
  return plan.periodType === 'market_days' ? t.pricing.marketDays(plan.marketDaysInPeriod || 10) : t.pricing.month;
}

function PlanCard({ plan, featureLabels, t }: { plan: PublicPlan; featureLabels: Map<string, string>; t: MarketingCopy }) {
  const granted = [...featureLabels.entries()].filter(([key]) => planHasFeature(plan, key));
  return (
    <article className={`${styles.planCard} ${plan.highlighted ? styles.planFeatured : ''}`}>
      {plan.highlighted ? (
        <span className={styles.planRibbon}>
          <Sparkles size={13} /> {t.pricing.popular}
        </span>
      ) : null}
      <h3 className={styles.planName}>{plan.name}</h3>
      <p className={styles.planPrice}>
        <strong>{formatRupees(plan.priceMonthlyInr)}</strong>
        <span>{t.pricing.per(planPeriod(plan, t))}</span>
      </p>
      <p className={styles.planLimits}>
        <span>{t.pricing.accounts(plan.mt5Accounts)}</span>
        <span>{t.pricing.strategies(plan.strategies)}</span>
      </p>
      <ul className={styles.planList}>
        {plan.features.map((f) => (
          <li key={`f-${f}`}>
            <Check size={15} /> {f}
          </li>
        ))}
        {granted.map(([key, label]) => (
          <li key={`g-${key}`}>
            <Check size={15} /> {label}
          </li>
        ))}
      </ul>
      <Link href={`/checkout?plan=${encodeURIComponent(plan.id)}`} className={plan.highlighted ? styles.btnPrimary : styles.btnGhost}>
        {t.pricing.get(plan.name)} <ArrowRight size={16} />
      </Link>
    </article>
  );
}

function HeroVisual({ t }: { t: MarketingCopy }) {
  // Decorative candles: heights/offsets chosen to read as an up-trend.
  const candles = [
    [38, 12, 0], [46, 20, 1], [30, 26, 0], [52, 22, 1], [44, 36, 1], [34, 44, 0],
    [58, 40, 1], [48, 54, 1], [40, 62, 0], [64, 58, 1], [56, 72, 1], [70, 80, 1],
  ] as const;
  return (
    <div className={styles.heroVisual} aria-hidden="true">
      <div className={styles.visualCard}>
        <div className={styles.visualHead}>
          <span className={styles.visualDot} />
          <span>XAUUSD · M15</span>
          <span className={styles.visualBias}>
            <Activity size={13} /> {t.hero.visual.bias}
          </span>
        </div>
        <div className={styles.candles}>
          {candles.map(([h, y, up], i) => (
            <span
              key={i}
              className={up ? styles.candleUp : styles.candleDown}
              style={{ height: `${h}%`, marginBottom: `${y * 0.6}%`, animationDelay: `${i * 70}ms` }}
            />
          ))}
          <svg className={styles.trendLine} viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points="0,88 15,78 28,80 42,64 55,58 68,44 82,34 100,16" />
          </svg>
        </div>
        <div className={styles.visualStats}>
          <div>
            <small>{t.hero.visual.auto}</small>
            <b className={styles.ok}>{t.hero.visual.running}</b>
          </div>
          <div>
            <small>{t.hero.visual.accounts}</small>
            <b>3 / 5</b>
          </div>
          <div>
            <small>{t.hero.visual.lock}</small>
            <b className={styles.gold}>{t.hero.visual.armed}</b>
          </div>
        </div>
      </div>
      <div className={`${styles.floatChip} ${styles.chipA}`}>
        <Radio size={14} /> {t.hero.visual.chipA}
      </div>
      <div className={`${styles.floatChip} ${styles.chipB}`}>
        <BrainCircuit size={14} /> {t.hero.visual.chipB}
      </div>
      <div className={`${styles.floatChip} ${styles.chipC}`}>
        <ShieldCheck size={14} /> {t.hero.visual.chipC}
      </div>
    </div>
  );
}

export function MarketingSite({ catalog, lang = 'en' }: { catalog: PublicCatalog | null; lang?: Lang }) {
  const t = MARKETING_COPY[lang];
  const plans = catalog?.plans ?? [];
  const addons = catalog?.addons ?? [];
  const label = (key: string, fallback: string) => t.featureLabels[key] ?? fallback;
  const featureLabels = new Map((catalog?.features ?? []).map((f) => [f.key, label(f.key, f.label)]));
  const featureRows = (catalog?.features ?? []).map((f) => ({ key: f.key, label: label(f.key, f.label) }));
  const langSwitch = (
    <div className={styles.langSwitch} role="group" aria-label={t.langLabel}>
      {LANG_OPTIONS.map((o) => (
        <Link
          key={o.id}
          href={o.id === 'en' ? '/' : `/?lang=${o.id}`}
          className={o.id === lang ? styles.langActive : undefined}
          aria-current={o.id === lang ? 'true' : undefined}
          lang={o.id}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );

  return (
    <div className={styles.site} lang={lang}>
      <div className={styles.bgGlow} aria-hidden="true" />

      {/* ── Navigation ─────────────────────────────────────────────── */}
      <header className={styles.nav}>
        <Link href="/" className={styles.brand}>
          <NexusAnimatedLogo size={34} />
          <span>
            TRADE <b>NEXUS AI</b>
          </span>
        </Link>
        <nav className={styles.navLinks} aria-label="Sections">
          <a href="#features">{t.nav.features}</a>
          <a href="#strategies">{t.nav.strategies}</a>
          <a href="#pricing">{t.nav.pricing}</a>
          <a href="#how">{t.nav.how}</a>
          <a href="#faq">{t.nav.faq}</a>
        </nav>
        <div className={styles.navActions}>
          <span className={styles.langDesktop}>{langSwitch}</span>
          <Link href="/login" className={styles.navSignIn}>
            {t.nav.signIn}
          </Link>
          <a href="#pricing" className={styles.btnPrimarySm}>
            {t.nav.getStarted}
          </a>
          <details className={styles.mobileMenu}>
            <summary aria-label={t.nav.menu}>
              <Menu size={20} className={styles.menuOpen} />
              <X size={20} className={styles.menuClose} />
            </summary>
            <div className={styles.mobileSheet}>
              <a href="#features">{t.nav.features}</a>
              <a href="#strategies">{t.nav.strategies}</a>
              <a href="#pricing">{t.nav.pricing}</a>
              <a href="#how">{t.nav.how}</a>
              <a href="#faq">{t.nav.faq}</a>
              <Link href="/login">{t.nav.signIn}</Link>
              {langSwitch}
            </div>
          </details>
        </div>
      </header>

      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.kicker}>
            <Sparkles size={14} /> {t.hero.kicker}
          </span>
          <h1 className={styles.heroTitle}>
            {t.hero.title1}
            <br />
            <span className={styles.gradientText}>{t.hero.title2}</span>
          </h1>
          <p className={styles.heroLede}>{t.hero.lede}</p>
          <div className={styles.heroCtas}>
            <a href="#pricing" className={styles.btnPrimary}>
              {t.hero.viewPlans} <ArrowRight size={16} />
            </a>
            <Link href="/login?mode=register" className={styles.btnGhost}>
              {t.hero.freeTrial}
            </Link>
          </div>
          <ul className={styles.heroTrust}>
            {t.hero.trust.map((item) => (
              <li key={item}>
                <Check size={14} /> {item}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual t={t} />
      </section>

      {/* ── Highlights marquee ─────────────────────────────────────── */}
      <div className={styles.marquee} aria-label="Highlights">
        <div className={styles.marqueeTrack}>
          {[...t.highlights, ...t.highlights].map((text, i) => (
            <span key={i} className={styles.marqueeItem} aria-hidden={i >= t.highlights.length}>
              {HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length]} {text}
            </span>
          ))}
        </div>
      </div>

      {/* ── Stats ──────────────────────────────────────────────────── */}
      <section className={styles.stats}>
        <div>
          <b>{STRATEGIES.length}+</b>
          <span>{t.stats.strategies}</span>
        </div>
        <div>
          <b>{CANDLE_PATTERNS.length}</b>
          <span>{t.stats.patterns}</span>
        </div>
        <div>
          <b>{t.stats.fusionValue}</b>
          <span>{t.stats.fusion}</span>
        </div>
        <div>
          <b>MT4 / MT5</b>
          <span>{t.stats.multi}</span>
        </div>
      </section>

      {/* ── Features ───────────────────────────────────────────────── */}
      <section id="features" className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.kicker}>
            <Gauge size={14} /> {t.features.kicker}
          </span>
          <h2>{t.features.title}</h2>
          <p>{t.features.text}</p>
        </div>
        <div className={styles.featureGrid}>
          {FEATURE_ICONS.map(([key, icon]) => {
            const f = t.featureCards[key];
            return (
              <article key={key} className={styles.featureCard}>
                <div className={styles.featureIcon}>{icon}</div>
                <span className={styles.featureTag}>{f.tag}</span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
                <ul>
                  {f.points.map((point) => (
                    <li key={point}>
                      <Check size={14} /> {fill(point)}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── Strategies ─────────────────────────────────────────────── */}
      <section id="strategies" className={`${styles.section} ${styles.strategyBand}`}>
        <div className={styles.sectionHead}>
          <span className={styles.kicker}>
            <LineChart size={14} /> {t.strategies.kicker}
          </span>
          <h2>{t.strategies.title}</h2>
          <p>{t.strategies.text}</p>
        </div>
        <div className={styles.strategyCloud}>
          {STRATEGIES.map((s) => (
            <span key={s} className={styles.strategyPill}>
              {s}
            </span>
          ))}
        </div>
      </section>

      {/* ── Pricing ────────────────────────────────────────────────── */}
      <section id="pricing" className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.kicker}>
            <CreditCard size={14} /> {t.pricing.kicker}
          </span>
          <h2>{t.pricing.title}</h2>
          <p>{t.pricing.text}</p>
        </div>

        {plans.length > 0 ? (
          <div className={styles.planGrid}>
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} featureLabels={featureLabels} t={t} />
            ))}
          </div>
        ) : (
          <p className={styles.unavailable}>
            {t.pricing.unavailable} <Link href="/login?mode=register">{t.pricing.unavailableLink}</Link>
          </p>
        )}

        {addons.length > 0 ? (
          <div className={styles.addonWrap}>
            <h3 className={styles.addonTitle}>
              <Zap size={18} /> {t.pricing.addons}
            </h3>
            <p className={styles.addonNote}>{t.pricing.addonNote}</p>
            <div className={styles.addonGrid}>
              {addons.map((a) => (
                <article key={a.id} className={styles.addonCard}>
                  <div>
                    <h4>{a.name}</h4>
                    <ul>
                      {a.features.map((f) => (
                        <li key={f}>
                          <Check size={14} /> {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className={styles.addonBuy}>
                    <p className={styles.addonPrice}>
                      <strong>{formatRupees(a.priceMonthlyInr)}</strong> <span>{t.pricing.per(planPeriod(a, t))}</span>
                    </p>
                    <Link href={`/checkout?plan=${encodeURIComponent(a.id)}`} className={styles.btnGhostSm}>
                      {t.pricing.add} <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}

        {plans.length > 0 && featureRows.length > 0 ? (
          <div className={styles.compareWrap}>
            <h3 className={styles.addonTitle}>
              <BarChart3 size={18} /> {t.pricing.compare}
            </h3>
            <div className={styles.compareScroll}>
              <table className={styles.compare}>
                <thead>
                  <tr>
                    <th scope="col">{t.pricing.compareFeature}</th>
                    {plans.map((p) => (
                      <th key={p.id} scope="col" className={p.highlighted ? styles.compareHot : undefined}>
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{t.pricing.price}</th>
                    {plans.map((p) => (
                      <td key={p.id}>
                        {formatRupees(p.priceMonthlyInr)} <small>{t.pricing.per(planPeriod(p, t))}</small>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">{t.pricing.mt5}</th>
                    {plans.map((p) => (
                      <td key={p.id}>{p.mt5Accounts}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">{t.pricing.activeStrategies}</th>
                    {plans.map((p) => (
                      <td key={p.id}>{p.strategies}</td>
                    ))}
                  </tr>
                  {featureRows.map((f) => (
                    <tr key={f.key}>
                      <th scope="row">{f.label}</th>
                      {plans.map((p) => (
                        <td key={p.id}>
                          {planHasFeature(p, f.key) ? (
                            <Check size={16} className={styles.yes} aria-label={t.pricing.included} />
                          ) : (
                            <span className={styles.no} aria-label={t.pricing.notIncluded}>
                              —
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">{t.pricing.manualAlways}</th>
                    {plans.map((p) => (
                      <td key={p.id}>
                        <Check size={16} className={styles.yes} aria-label={t.pricing.included} />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>

      {/* ── How it works ───────────────────────────────────────────── */}
      <section id="how" className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.kicker}>
            <Workflow size={14} /> {t.how.kicker}
          </span>
          <h2>{t.how.title}</h2>
        </div>
        <div className={styles.steps}>
          {t.how.steps.map((step, i) => (
            <article key={step.title} className={styles.step}>
              <span className={styles.stepNo}>{String(i + 1).padStart(2, '0')}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ── FAQ ────────────────────────────────────────────────────── */}
      <section id="faq" className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.kicker}>
            <Sparkles size={14} /> {t.faq.kicker}
          </span>
          <h2>{t.faq.title}</h2>
        </div>
        <div className={styles.faq}>
          {t.faq.items.map((f) => (
            <details key={f.q} className={styles.faqItem}>
              <summary>
                {f.q} <ChevronDown size={18} />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── Final CTA ──────────────────────────────────────────────── */}
      <section className={styles.cta}>
        <h2>
          {t.cta.title1} <span className={styles.gradientText}>{t.cta.title2}</span>
        </h2>
        <p>{t.cta.text}</p>
        <div className={styles.heroCtas}>
          <a href="#pricing" className={styles.btnPrimary}>
            {t.cta.choose} <ArrowRight size={16} />
          </a>
          <Link href="/login" className={styles.btnGhost}>
            {t.cta.signIn}
          </Link>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────── */}
      <footer className={styles.footer}>
        <div className={styles.footerTop}>
          <Link href="/" className={styles.brand}>
            <NexusAnimatedLogo size={28} />
            <span>
              TRADE <b>NEXUS AI</b>
            </span>
          </Link>
          <nav aria-label="Footer">
            <a href="#features">{t.nav.features}</a>
            <a href="#pricing">{t.nav.pricing}</a>
            <a href="#faq">{t.nav.faq}</a>
            <Link href="/login">{t.nav.signIn}</Link>
          </nav>
          {langSwitch}
        </div>
        <p className={styles.disclaimer}>{t.footer.disclaimer}</p>
        <p className={styles.copy}>© {new Date().getFullYear()} Trade Nexus AI. {t.footer.rights}</p>
      </footer>
    </div>
  );
}
