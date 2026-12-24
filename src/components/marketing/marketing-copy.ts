/** Website text in English, Marathi and Hindi. Strategy and pattern names stay in English (proper names). */

import { hi } from './marketing-copy-hi';

export type Lang = 'en' | 'mr' | 'hi';

export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'mr' || v === 'hi';

export type FeatureKey =
  | 'auto'
  | 'fusion'
  | 'telegram'
  | 'candle'
  | 'risk'
  | 'multi'
  | 'intel'
  | 'research'
  | 'alerts';

type FeatureCopy = { tag: string; title: string; text: string; points: string[] };

export type MarketingCopy = {
  nav: { features: string; strategies: string; pricing: string; how: string; faq: string; signIn: string; getStarted: string; menu: string };
  hero: {
    kicker: string;
    title1: string;
    title2: string;
    lede: string;
    viewPlans: string;
    freeTrial: string;
    trust: [string, string, string];
    visual: { bias: string; auto: string; running: string; accounts: string; lock: string; armed: string; chipA: string; chipB: string; chipC: string };
  };
  highlights: string[];
  stats: { strategies: string; patterns: string; fusion: string; fusionValue: string; multi: string };
  features: { kicker: string; title: string; text: string };
  featureCards: Record<FeatureKey, FeatureCopy>;
  strategies: { kicker: string; title: string; text: string };
  india: {
    nav: string; kicker: string; title: string; text: string;
    cards: Array<{ tag: string; title: string; text: string; points: string[] }>;
    soon: string; note: string;
  };
  results: {
    nav: string; kicker: string; title: string; text: string; period: string;
    strategy: string; market: string; trades: string; winRate: string; profitFactor: string; net: string; drawdown: string;
    best: string; note: string;
    goldTitle: string; goldText: string; goldPeriod: string; goldBest: string; bothSides: string;
  };
  pricing: {
    kicker: string;
    title: string;
    text: string;
    popular: string;
    get: (plan: string) => string;
    accounts: (n: number) => string;
    strategies: (n: number) => string;
    per: (period: string) => string;
    month: string;
    marketDays: (n: number) => string;
    unavailable: string;
    unavailableLink: string;
    addons: string;
    addonNote: string;
    add: string;
    compare: string;
    compareFeature: string;
    price: string;
    mt5: string;
    activeStrategies: string;
    manualAlways: string;
    included: string;
    notIncluded: string;
  };
  /** Marathi labels for plan feature keys (API labels are English). */
  featureLabels: Partial<Record<string, string>>;
  how: { kicker: string; title: string; steps: Array<{ title: string; text: string }> };
  faq: { kicker: string; title: string; items: Array<{ q: string; a: string }> };
  cta: { title1: string; title2: string; text: string; choose: string; signIn: string };
  footer: { disclaimer: string; rights: string };
  langLabel: string;
};

const en: MarketingCopy = {
  nav: {
    features: 'Features',
    strategies: 'Strategies',
    pricing: 'Pricing',
    how: 'How it works',
    faq: 'FAQ',
    signIn: 'Sign in',
    getStarted: 'Get started',
    menu: 'Menu',
  },
  hero: {
    kicker: 'AI trading workspace for MT5',
    title1: 'Trade smarter.',
    title2: 'Let AI do the heavy lifting.',
    lede:
      'Trade Nexus AI connects your MetaTrader accounts to proven strategies, a Fusion AI agent, Telegram signals and smart risk controls, so you trade with discipline, even while you sleep.',
    viewPlans: 'View plans',
    freeTrial: 'Start free trial',
    trust: ['Your funds stay with your broker', 'Pay with UPI, card or netbanking', 'Instant activation'],
    visual: {
      bias: 'Bullish bias',
      auto: 'Auto-trade',
      running: 'Running',
      accounts: 'Accounts',
      lock: 'Profit lock',
      armed: 'Armed',
      chipA: 'Telegram signal copied',
      chipB: 'Fusion: Technical · News · Social',
      chipC: 'News filter: CPI in 30 min',
    },
  },
  highlights: [
    'Gold (XAUUSD) specialists',
    'Rule engine + AI',
    'Forex & Indian markets',
    'Web, Android & PWA',
    'Secure, verified payments',
    'Runs 24×5 on your MT5',
  ],
  stats: {
    strategies: 'Auto-trade strategies',
    patterns: 'Candlestick patterns, 2 markets',
    fusion: 'Technical · News · Social AI',
    fusionValue: '3-in-1',
    multi: 'Multi-broker, multi-account',
  },
  features: {
    kicker: 'Everything in one workspace',
    title: 'Built for traders who want an edge, not more screens',
    text: 'From signal to execution to protection: every tool you need, working together.',
  },
  featureCards: {
    auto: {
      tag: 'Automation',
      title: 'AI auto-trade on MT5',
      text: 'Pick a strategy, set your risk once and let every connected MT5 account run its own engine in parallel, around the clock.',
      points: [
        '{strategies}+ ready strategies: gold scalping, SMC, ICT, breakout, range, trend and MRPC',
        'Separate strategy, lot size and risk for each account',
        'Live auto-trade console with alerts sent today',
        'Existing trades always stay manageable, even after a plan ends',
      ],
    },
    fusion: {
      tag: 'Fusion AI',
      title: 'Fusion AI agent',
      text: 'One brain that reads the market three ways: technical structure, economic news and social sentiment, and turns it into a clear bias.',
      points: [
        'Technical · News · Social fusion with a live market-bias banner',
        'Trade studies, journal and economic calendar in one place',
        'Caution panel before high-impact events',
        'Speaks your language: English, मराठी and हिंदी',
      ],
    },
    telegram: {
      tag: 'Telegram',
      title: 'Telegram signals → auto-trade',
      text: 'Connect the Telegram groups you already follow. Signals are parsed, shown live and, if you want, copied straight into MT5.',
      points: [
        'Connect several groups and pick which ones to follow',
        'Parser templates for different signal formats',
        'Alert feed by strategy, with entries sent today',
        'Telegram auto-trade with peak-lock profit protection',
      ],
    },
    candle: {
      tag: 'Price action',
      title: 'Candlestick suites: Forex & India',
      text: 'Classic reversal patterns, scanned with swing structure and risk-reward rules, for forex and gold as well as Indian indices.',
      points: [
        'Patterns: {patterns}',
        'India suite for NSE indices like NIFTY, with ITM option helpers',
        'Breakout entries, minimum risk-reward and session timing',
        'Performance stats, recent signals and Telegram alerts',
      ],
    },
    risk: {
      tag: 'Risk',
      title: 'Profit protection & loss guard',
      text: 'Keep what you earn. Locks, trails and guards watch every position so one bad move does not undo a good day.',
      points: [
        'Profit-protect presets and trailing locks per trade',
        'Daily profit lock: book gains and re-arm automatically',
        'Loss guard to stop new entries after a set loss',
        'News risk filter pauses trading around high-impact releases',
      ],
    },
    multi: {
      tag: 'Multi-account',
      title: 'Many accounts, one screen',
      text: 'Connect MT4 and MT5 accounts from different brokers and control them together, from bulk orders to one-click closes.',
      points: [
        'Multi-account trade: send one order to many accounts',
        'Open positions across all terminals, live P&L',
        'Bulk stop-loss changes, pending orders and order edits',
        'Broker trade history for every account',
      ],
    },
    intel: {
      tag: 'Intelligence',
      title: 'News, AI scan & market watch',
      text: 'Know what moves the market before it moves. Impact-scored economic news, AI analysis and fast charts in one workspace.',
      points: [
        'Economic calendar with impact scoring and FOMC tone reading',
        'Pre-release outlook and volatility context for each event',
        'AI scan: signal and context for any symbol you choose',
        'Market watch and interactive charts with your own symbol list',
      ],
    },
    research: {
      tag: 'Research',
      title: 'Backtest & reports',
      text: 'Test an idea on history before risking a rupee, then track live results with clear reports.',
      points: [
        'Strategy backtests with stop-loss, partial closes and re-entry simulated',
        'Capital challenge plans: $100→$1000, $500→$5000, $1000→$10000',
        'Trade reports, trade history and equity curves',
        'Daily performance reports delivered on Telegram',
      ],
    },
    alerts: {
      tag: 'Everywhere',
      title: 'Alerts, voice & mobile app',
      text: 'Never miss a trade. Get push alerts with spoken voice, Telegram messages and a full mobile app in your pocket.',
      points: [
        'Push notifications with voice read-out',
        'Telegram alerts for entries, exits and news',
        'Android app and installable web app (PWA)',
        'Light and dark themes with colour presets',
      ],
    },
  },
  strategies: {
    kicker: 'Strategy library',
    title: 'Proven playbooks, ready to switch on',
    text: 'Gold specialists, smart-money concepts, breakouts and scalpers. Backtest any of them before going live.',
  },
  pricing: {
    kicker: 'Simple pricing in ₹',
    title: 'Choose your plan',
    text: 'Upgrade any time. Pay securely and your plan activates the moment the payment is verified.',
    popular: 'Most popular',
    get: (plan) => `Get ${plan}`,
    accounts: (n) => `${n} MT5 account${n === 1 ? '' : 's'}`,
    strategies: (n) => `${n} strateg${n === 1 ? 'y' : 'ies'}`,
    per: (period) => `/ ${period}`,
    month: 'month',
    marketDays: (n) => `${n} market days`,
    unavailable: 'Plans are loading slowly right now.',
    unavailableLink: 'Create an account and choose a plan from Billing.',
    addons: 'Add-ons',
    addonNote: 'Add these on top of an active plan.',
    add: 'Add',
    compare: 'Compare plans',
    compareFeature: 'Feature',
    price: 'Price',
    mt5: 'MT5 accounts',
    activeStrategies: 'Active strategies',
    manualAlways: 'Manual trading, positions & closes',
    included: 'Included',
    notIncluded: 'Not included',
  },
  india: {
    nav: 'India',
    kicker: 'Indian markets',
    title: 'NIFTY, BANKNIFTY and SENSEX strategies',
    text: 'The same discipline for Indian index options: setups on the index chart, traded with the at-the-money option.',
    cards: [
      {
        tag: 'Telegram alerts',
        title: 'India Index Strategies',
        text: 'Nine index strategies watch NIFTY, BANKNIFTY and SENSEX and send every step to your Telegram group.',
        points: ['Setup, entry with the ATM option, TP1 and exit', 'Pick the strategy, index and timeframe', 'No broker account needed for alerts'],
      },
      {
        tag: 'Automation',
        title: 'India auto trade',
        text: 'Index setups traded with ATM options through your Dhan account, with stop loss, targets and a 3:15 PM square-off.',
        points: ['Half booked at TP1, stop to cost', 'Optional trailing stop', 'Paper trading while it is being tested'],
      },
      {
        tag: 'Research',
        title: 'India backtest',
        text: 'Test any strategy on up to one year of one-minute index data before you use it.',
        points: ['Win rate, profit factor and drawdown', 'Estimated option P&L after charges', 'Results by month and by index'],
      },
    ],
    soon: 'Coming soon',
    note: 'Options trading carries a high level of risk. Alerts are information, not investment advice.',
  },
  results: {
    nav: 'Results',
    kicker: 'Backtest results',
    title: 'How the strategies did',
    text: 'Every forex candlestick strategy, tested on the last year of hourly candles with the default settings. Updated every day.',
    period: 'Period: {from} – {to} · {timeframe} candles',
    strategy: 'Strategy',
    market: 'Symbol',
    trades: 'Trades',
    winRate: 'Win rate',
    profitFactor: 'Profit factor',
    net: 'Net (pips)',
    drawdown: 'Max drawdown (pips)',
    best: 'The {count} best of {total} strategy and symbol pairs with at least 10 trades. Sign in to see all of them.',
    note: 'Backtest on past data, before spread, commission and slippage. Past results do not guarantee future returns.',
    goldTitle: 'Gold strategies',
    goldText: 'The auto-trade strategies for XAUUSD, each on its own timeframe with its default stop and target, over the last three months. Updated every day.',
    goldPeriod: 'Period: {from} – {to} · XAUUSD candles from MT5',
    goldBest: 'The {count} best of {total} strategies with at least 10 trades.',
    bothSides: 'BUY / SELL',
  },
  featureLabels: {},
  how: {
    kicker: 'How it works',
    title: 'From sign-up to auto-trading in minutes',
    steps: [
      { title: 'Choose your plan', text: 'Compare plans below and pick the one that fits how many accounts and strategies you run.' },
      { title: 'Create your account', text: 'Sign up with your email in under a minute. Already a member? Just sign in.' },
      {
        title: 'Pay & start trading',
        text: 'Pay securely with UPI, card or netbanking. Your plan activates instantly and you land on your dashboard.',
      },
    ],
  },
  faq: {
    kicker: 'FAQ',
    title: 'Questions, answered',
    items: [
      {
        q: 'Which brokers and platforms are supported?',
        a: 'Any broker that offers MetaTrader 5 (and MT4 for many features). You connect your own accounts from Broker accounts; your money stays with your broker.',
      },
      {
        q: 'How do I pay, and when does my plan start?',
        a: 'Payments go through Razorpay: UPI, cards and netbanking. As soon as the payment is verified, your plan is active and an invoice is created in Billing.',
      },
      {
        q: 'Can I try it before paying?',
        a: 'Yes. A new account starts with a free trial on market-open days, so you can connect an account and explore before choosing a plan.',
      },
      {
        q: 'What happens when my plan ends?',
        a: 'New automated entries pause until you renew. Your open positions are never closed or blocked: you can always manage, modify and close them.',
      },
      {
        q: 'What are add-ons?',
        a: 'Extras you add on top of an active plan, such as Telegram auto-trade. They run for a calendar month alongside your plan.',
      },
      {
        q: 'Does it guarantee profit?',
        a: 'No tool can. Trade Nexus AI automates and protects your trading, but markets carry risk and past or backtested results do not guarantee future returns.',
      },
    ],
  },
  cta: {
    title1: 'Ready to trade with',
    title2: 'discipline on autopilot?',
    text: 'Pick a plan, connect your MT5 and let Trade Nexus AI work for you.',
    choose: 'Choose a plan',
    signIn: 'Sign in',
  },
  footer: {
    disclaimer:
      'Trading forex, gold, indices and derivatives carries a high level of risk and may not be suitable for every investor. Automated strategies, AI analysis and backtests do not guarantee profit; past performance is not indicative of future results. Trade only with money you can afford to lose.',
    rights: 'All rights reserved.',
  },
  langLabel: 'Language',
};

const mr: MarketingCopy = {
  nav: {
    features: 'वैशिष्ट्ये',
    strategies: 'स्ट्रॅटेजी',
    pricing: 'किंमत',
    how: 'कसे काम करते',
    faq: 'प्रश्नोत्तरे',
    signIn: 'साइन इन',
    getStarted: 'सुरुवात करा',
    menu: 'मेनू',
  },
  hero: {
    kicker: 'MT5 साठी AI ट्रेडिंग वर्कस्पेस',
    title1: 'हुशारीने ट्रेड करा.',
    title2: 'मेहनतीचे काम AI करेल.',
    lede:
      'Trade Nexus AI तुमची MetaTrader खाती सिद्ध स्ट्रॅटेजी, Fusion AI एजंट, Telegram सिग्नल आणि स्मार्ट रिस्क कंट्रोलशी जोडते. त्यामुळे तुम्ही झोपेत असतानाही तुमचे ट्रेडिंग शिस्तीत चालू राहते.',
    viewPlans: 'प्लॅन पाहा',
    freeTrial: 'मोफत ट्रायल सुरू करा',
    trust: ['तुमचे पैसे तुमच्या ब्रोकरकडेच राहतात', 'UPI, कार्ड किंवा नेटबँकिंगने पेमेंट', 'लगेच प्लॅन सुरू'],
    visual: {
      bias: 'तेजीचा कल',
      auto: 'ऑटो-ट्रेड',
      running: 'चालू',
      accounts: 'खाती',
      lock: 'प्रॉफिट लॉक',
      armed: 'सज्ज',
      chipA: 'Telegram सिग्नल कॉपी झाला',
      chipB: 'Fusion: टेक्निकल · बातम्या · सोशल',
      chipC: 'न्यूज फिल्टर: CPI ३० मिनिटांत',
    },
  },
  highlights: [
    'सोने (XAUUSD) तज्ज्ञ',
    'रूल इंजिन + AI',
    'फॉरेक्स आणि भारतीय बाजार',
    'वेब, Android आणि PWA',
    'सुरक्षित, पडताळलेले पेमेंट',
    'तुमच्या MT5 वर 24×5 चालते',
  ],
  stats: {
    strategies: 'ऑटो-ट्रेड स्ट्रॅटेजी',
    patterns: 'कँडलस्टिक पॅटर्न, २ बाजार',
    fusion: 'टेक्निकल · बातम्या · सोशल AI',
    fusionValue: '३-इन-१',
    multi: 'अनेक ब्रोकर, अनेक खाती',
  },
  features: {
    kicker: 'सर्व काही एकाच ठिकाणी',
    title: 'जास्त स्क्रीन नव्हे, तर आघाडी हवी असणाऱ्या ट्रेडर्ससाठी',
    text: 'सिग्नलपासून ट्रेडपर्यंत आणि संरक्षणापर्यंत: तुम्हाला लागणारे प्रत्येक साधन, एकत्र काम करणारे.',
  },
  featureCards: {
    auto: {
      tag: 'ऑटोमेशन',
      title: 'MT5 वर AI ऑटो-ट्रेड',
      text: 'स्ट्रॅटेजी निवडा, रिस्क एकदाच ठरवा, आणि जोडलेले प्रत्येक MT5 खाते स्वतःचे इंजिन समांतर, दिवस-रात्र चालवेल.',
      points: [
        '{strategies}+ तयार स्ट्रॅटेजी: गोल्ड स्कॅल्पिंग, SMC, ICT, ब्रेकआउट, रेंज, ट्रेंड आणि MRPC',
        'प्रत्येक खात्यासाठी वेगळी स्ट्रॅटेजी, लॉट साइज आणि रिस्क',
        'आज पाठवलेल्या अलर्टसह लाइव्ह ऑटो-ट्रेड कन्सोल',
        'प्लॅन संपला तरी चालू ट्रेड नेहमी तुमच्या हातात राहतात',
      ],
    },
    fusion: {
      tag: 'Fusion AI',
      title: 'Fusion AI एजंट',
      text: 'बाजार तीन प्रकारे वाचणारा एक मेंदू: टेक्निकल रचना, आर्थिक बातम्या आणि सोशल मूड, आणि त्यातून स्पष्ट कल.',
      points: [
        'लाइव्ह मार्केट-कल बॅनरसह टेक्निकल · बातम्या · सोशल यांचे एकत्रीकरण',
        'ट्रेड स्टडी, जर्नल आणि आर्थिक कॅलेंडर एकाच ठिकाणी',
        'मोठ्या बातम्यांपूर्वी सावधगिरीचा पॅनल',
        'तुमच्या भाषेत: English, मराठी आणि हिंदी',
      ],
    },
    telegram: {
      tag: 'Telegram',
      title: 'Telegram सिग्नल → ऑटो-ट्रेड',
      text: 'तुम्ही फॉलो करता ते Telegram ग्रुप जोडा. सिग्नल आपोआप वाचले जातात, लाइव्ह दिसतात आणि हवे असल्यास थेट MT5 मध्ये कॉपी होतात.',
      points: [
        'अनेक ग्रुप जोडा आणि कोणते फॉलो करायचे ते निवडा',
        'वेगवेगळ्या सिग्नल फॉरमॅटसाठी पार्सर टेम्पलेट',
        'स्ट्रॅटेजीनुसार अलर्ट फीड, आज घेतलेल्या एंट्रीसह',
        'पीक-लॉक प्रॉफिट संरक्षणासह Telegram ऑटो-ट्रेड',
      ],
    },
    candle: {
      tag: 'प्राइस ॲक्शन',
      title: 'कँडलस्टिक सूट: फॉरेक्स आणि भारत',
      text: 'स्विंग रचना आणि रिस्क-रिवॉर्ड नियमांसह क्लासिक रिव्हर्सल पॅटर्न, फॉरेक्स व सोन्यासाठी आणि भारतीय इंडेक्ससाठीही.',
      points: [
        'पॅटर्न: {patterns}',
        'NIFTY सारख्या NSE इंडेक्ससाठी India सूट, ITM ऑप्शन मदतीसह',
        'ब्रेकआउट एंट्री, किमान रिस्क-रिवॉर्ड आणि सेशन वेळ',
        'कामगिरीची आकडेवारी, अलीकडचे सिग्नल आणि Telegram अलर्ट',
      ],
    },
    risk: {
      tag: 'रिस्क',
      title: 'प्रॉफिट संरक्षण आणि लॉस गार्ड',
      text: 'कमावलेला नफा जपा. लॉक, ट्रेल आणि गार्ड प्रत्येक पोझिशनवर लक्ष ठेवतात, म्हणजे एका चुकीने चांगला दिवस वाया जात नाही.',
      points: [
        'प्रत्येक ट्रेडसाठी प्रॉफिट-प्रोटेक्ट प्रीसेट आणि ट्रेलिंग लॉक',
        'दैनिक प्रॉफिट लॉक: नफा बुक करा आणि आपोआप पुन्हा सज्ज',
        'ठरलेल्या तोट्यानंतर नवीन एंट्री थांबवणारा लॉस गार्ड',
        'मोठ्या बातम्यांच्या वेळी ट्रेडिंग थांबवणारा न्यूज रिस्क फिल्टर',
      ],
    },
    multi: {
      tag: 'अनेक खाती',
      title: 'अनेक खाती, एकच स्क्रीन',
      text: 'वेगवेगळ्या ब्रोकरची MT4 आणि MT5 खाती जोडा आणि एकत्र नियंत्रित करा: बल्क ऑर्डरपासून एका क्लिकमध्ये क्लोजपर्यंत.',
      points: [
        'मल्टी-अकाउंट ट्रेड: एकच ऑर्डर अनेक खात्यांवर',
        'सर्व टर्मिनलवरच्या ओपन पोझिशन, लाइव्ह नफा-तोटा',
        'एकत्र स्टॉप-लॉस बदल, पेंडिंग ऑर्डर आणि ऑर्डर एडिट',
        'प्रत्येक खात्याचा ब्रोकर ट्रेड इतिहास',
      ],
    },
    intel: {
      tag: 'बाजार माहिती',
      title: 'बातम्या, AI स्कॅन आणि मार्केट वॉच',
      text: 'बाजार हलण्याआधीच काय हलवणार ते जाणून घ्या. परिणामानुसार गुण दिलेल्या आर्थिक बातम्या, AI विश्लेषण आणि वेगवान चार्ट.',
      points: [
        'परिणाम-गुण आणि FOMC टोन वाचनासह आर्थिक कॅलेंडर',
        'प्रत्येक बातमीपूर्वीचा अंदाज आणि अस्थिरतेची माहिती',
        'AI स्कॅन: तुम्ही निवडलेल्या कोणत्याही सिम्बॉलसाठी सिग्नल आणि संदर्भ',
        'तुमच्या सिम्बॉल यादीसह मार्केट वॉच आणि इंटरॲक्टिव्ह चार्ट',
      ],
    },
    research: {
      tag: 'संशोधन',
      title: 'बॅकटेस्ट आणि रिपोर्ट',
      text: 'एक रुपयाही धोक्यात घालण्यापूर्वी कल्पना इतिहासावर तपासा, आणि नंतर स्पष्ट रिपोर्टमधून लाइव्ह निकाल पाहा.',
      points: [
        'स्टॉप-लॉस, पार्शल क्लोज आणि री-एंट्रीसह स्ट्रॅटेजी बॅकटेस्ट',
        'कॅपिटल चॅलेंज प्लॅन: $100→$1000, $500→$5000, $1000→$10000',
        'ट्रेड रिपोर्ट, ट्रेड इतिहास आणि इक्विटी कर्व्ह',
        'दररोजचा कामगिरी रिपोर्ट Telegram वर',
      ],
    },
    alerts: {
      tag: 'सर्वत्र',
      title: 'अलर्ट, आवाज आणि मोबाइल ॲप',
      text: 'एकही ट्रेड चुकवू नका. आवाजात वाचले जाणारे पुश अलर्ट, Telegram मेसेज आणि खिशात पूर्ण मोबाइल ॲप.',
      points: [
        'आवाजात वाचून दाखवणारे पुश नोटिफिकेशन',
        'एंट्री, एक्झिट आणि बातम्यांसाठी Telegram अलर्ट',
        'Android ॲप आणि इन्स्टॉल करता येणारे वेब ॲप (PWA)',
        'रंग प्रीसेटसह लाइट आणि डार्क थीम',
      ],
    },
  },
  strategies: {
    kicker: 'स्ट्रॅटेजी लायब्ररी',
    title: 'सिद्ध पद्धती, फक्त सुरू करायच्या',
    text: 'सोन्याचे तज्ज्ञ, स्मार्ट-मनी संकल्पना, ब्रेकआउट आणि स्कॅल्पर. लाइव्ह जाण्यापूर्वी कोणतीही बॅकटेस्ट करून पाहा.',
  },
  pricing: {
    kicker: '₹ मध्ये सोपी किंमत',
    title: 'तुमचा प्लॅन निवडा',
    text: 'कधीही अपग्रेड करा. सुरक्षित पेमेंट करा, आणि पेमेंट पडताळले की लगेच प्लॅन सुरू.',
    popular: 'सर्वाधिक लोकप्रिय',
    get: (plan) => `${plan} घ्या`,
    accounts: (n) => `${n} MT5 खाते`,
    strategies: (n) => `${n} स्ट्रॅटेजी`,
    per: (period) => `/ ${period}`,
    month: 'महिना',
    marketDays: (n) => `${n} मार्केट दिवस`,
    unavailable: 'प्लॅन सध्या लोड होण्यास वेळ लागत आहे.',
    unavailableLink: 'खाते तयार करा आणि Billing मधून प्लॅन निवडा.',
    addons: 'ॲड-ऑन',
    addonNote: 'चालू प्लॅनसोबत हे जोडता येतात.',
    add: 'जोडा',
    compare: 'प्लॅनची तुलना',
    compareFeature: 'वैशिष्ट्य',
    price: 'किंमत',
    mt5: 'MT5 खाती',
    activeStrategies: 'चालू स्ट्रॅटेजी',
    manualAlways: 'मॅन्युअल ट्रेडिंग, पोझिशन आणि क्लोज',
    included: 'समाविष्ट',
    notIncluded: 'समाविष्ट नाही',
  },
  india: {
    nav: 'भारत',
    kicker: 'भारतीय बाजार',
    title: 'NIFTY, BANKNIFTY आणि SENSEX स्ट्रॅटेजी',
    text: 'भारतीय इंडेक्स ऑप्शनसाठीही तीच शिस्त: इंडेक्स चार्टवर सेटअप, आणि ATM ऑप्शनमध्ये ट्रेड.',
    cards: [
      {
        tag: 'Telegram अलर्ट',
        title: 'India Index Strategies',
        text: 'नऊ इंडेक्स स्ट्रॅटेजी NIFTY, BANKNIFTY आणि SENSEX वर लक्ष ठेवतात आणि प्रत्येक टप्पा तुमच्या Telegram ग्रुपला पाठवतात.',
        points: ['सेटअप, ATM ऑप्शनसह एंट्री, TP1 आणि एक्झिट', 'स्ट्रॅटेजी, इंडेक्स आणि टाइमफ्रेम तुम्ही निवडा', 'अलर्टसाठी ब्रोकर अकाउंट लागत नाही'],
      },
      {
        tag: 'ऑटोमेशन',
        title: 'India ऑटो-ट्रेड',
        text: 'तुमच्या Dhan अकाउंटमधून ATM ऑप्शनमध्ये इंडेक्स सेटअपचे ट्रेड, स्टॉप लॉस, टार्गेट आणि दुपारी 3:15 ला स्क्वेअर-ऑफसह.',
        points: ['TP1 ला अर्धा बुक, स्टॉप कॉस्टला', 'हवा असल्यास ट्रेलिंग स्टॉप', 'चाचणी सुरू असेपर्यंत पेपर ट्रेडिंग'],
      },
      {
        tag: 'संशोधन',
        title: 'India बॅकटेस्ट',
        text: 'कोणतीही स्ट्रॅटेजी वापरण्याआधी एक वर्षापर्यंतच्या एक-मिनिट इंडेक्स डेटावर तपासा.',
        points: ['विन रेट, प्रॉफिट फॅक्टर आणि ड्रॉडाउन', 'चार्जेस वजा करून ऑप्शन P&L चा अंदाज', 'महिन्यानुसार आणि इंडेक्सनुसार निकाल'],
      },
    ],
    soon: 'लवकरच',
    note: 'ऑप्शन ट्रेडिंगमध्ये मोठा धोका असतो. अलर्ट ही माहिती आहे, गुंतवणूक सल्ला नाही.',
  },
  results: {
    nav: 'निकाल',
    kicker: 'बॅकटेस्ट निकाल',
    title: 'स्ट्रॅटेजी कशा चालल्या',
    text: 'प्रत्येक फॉरेक्स कँडलस्टिक स्ट्रॅटेजी, मागच्या वर्षाच्या एक-तास कँडलवर डिफॉल्ट सेटिंगने तपासलेली. रोज अपडेट होते.',
    period: 'कालावधी: {from} – {to} · {timeframe} कँडल',
    strategy: 'स्ट्रॅटेजी',
    market: 'सिम्बॉल',
    trades: 'ट्रेड',
    winRate: 'विन रेट',
    profitFactor: 'प्रॉफिट फॅक्टर',
    net: 'निव्वळ (पिप्स)',
    drawdown: 'कमाल ड्रॉडाउन (पिप्स)',
    best: 'किमान 10 ट्रेड असलेल्या {total} पैकी सर्वोत्तम {count}. सगळे पाहण्यासाठी साइन इन करा.',
    note: 'मागील डेटावरचा बॅकटेस्ट, स्प्रेड, कमिशन आणि स्लिपेज आधी. मागील निकाल भविष्यातील परताव्याची हमी देत नाहीत.',
    goldTitle: 'गोल्ड स्ट्रॅटेजी',
    goldText: 'XAUUSD साठीच्या ऑटो-ट्रेड स्ट्रॅटेजी, प्रत्येकी तिच्या स्वतःच्या टाइमफ्रेमवर आणि डिफॉल्ट स्टॉप व टार्गेटसह, मागच्या तीन महिन्यांवर तपासलेल्या. रोज अपडेट होते.',
    goldPeriod: 'कालावधी: {from} – {to} · MT5 वरील XAUUSD कँडल',
    goldBest: 'किमान 10 ट्रेड असलेल्या {total} पैकी सर्वोत्तम {count} स्ट्रॅटेजी.',
    bothSides: 'BUY / SELL',
  },
  featureLabels: {
    auto_trade: 'स्ट्रॅटेजी आणि AI ऑटो-ट्रेड',
    telegram_signals: 'Telegram ग्रुप सिग्नल (जोडणे, पाहणे, अलर्ट)',
    telegram_auto_trade: 'Telegram सिग्नल → ऑटो-ट्रेड',
    candlestick: 'कँडलस्टिक स्ट्रॅटेजी',
    india_candlestick: 'India कँडलस्टिक स्ट्रॅटेजी',
    india_auto_trade: 'India ऑटो-ट्रेड (इंडेक्स ऑप्शन)',
    india_fusion: 'India Fusion AI एजंट',
    fusion_agent: 'Fusion AI एजंट',
    multi_trade: 'मल्टी-अकाउंट ट्रेड (बल्क ऑर्डर)',
    backtest: 'बॅकटेस्ट',
    reports: 'रिपोर्ट',
  },
  how: {
    kicker: 'कसे काम करते',
    title: 'साइन-अपपासून ऑटो-ट्रेडिंगपर्यंत काही मिनिटांत',
    steps: [
      { title: 'तुमचा प्लॅन निवडा', text: 'खालील प्लॅनची तुलना करा आणि तुमच्या खात्यांच्या व स्ट्रॅटेजीच्या संख्येला साजेसा प्लॅन निवडा.' },
      { title: 'खाते तयार करा', text: 'एका मिनिटात ईमेलने साइन-अप करा. आधीच सदस्य आहात? फक्त साइन इन करा.' },
      {
        title: 'पेमेंट करा आणि ट्रेडिंग सुरू करा',
        text: 'UPI, कार्ड किंवा नेटबँकिंगने सुरक्षित पेमेंट करा. प्लॅन लगेच सुरू होतो आणि तुम्ही थेट डॅशबोर्डवर पोहोचता.',
      },
    ],
  },
  faq: {
    kicker: 'प्रश्नोत्तरे',
    title: 'तुमच्या प्रश्नांची उत्तरे',
    items: [
      {
        q: 'कोणते ब्रोकर आणि प्लॅटफॉर्म चालतात?',
        a: 'MetaTrader 5 देणारा कोणताही ब्रोकर (आणि अनेक वैशिष्ट्यांसाठी MT4). तुम्ही Broker accounts मधून स्वतःची खाती जोडता; तुमचे पैसे तुमच्या ब्रोकरकडेच राहतात.',
      },
      {
        q: 'पेमेंट कसे करायचे, आणि प्लॅन कधी सुरू होतो?',
        a: 'पेमेंट Razorpay द्वारे होते: UPI, कार्ड आणि नेटबँकिंग. पेमेंट पडताळले की लगेच प्लॅन सुरू होतो आणि Billing मध्ये इनव्हॉइस तयार होते.',
      },
      {
        q: 'पैसे भरण्यापूर्वी वापरून पाहता येईल का?',
        a: 'हो. नवीन खात्याला मार्केट-चालू दिवसांसाठी मोफत ट्रायल मिळते, म्हणजे प्लॅन निवडण्यापूर्वी खाते जोडून सगळे पाहता येते.',
      },
      {
        q: 'प्लॅन संपल्यावर काय होते?',
        a: 'रिन्यू करेपर्यंत नवीन ऑटोमेटेड एंट्री थांबतात. तुमच्या ओपन पोझिशन कधीही बंद किंवा ब्लॉक होत नाहीत: त्या तुम्ही नेहमी सांभाळू, बदलू आणि बंद करू शकता.',
      },
      {
        q: 'ॲड-ऑन म्हणजे काय?',
        a: 'चालू प्लॅनसोबत जोडता येणारी अतिरिक्त सुविधा, उदा. Telegram ऑटो-ट्रेड. ती प्लॅनसोबत एक कॅलेंडर महिना चालते.',
      },
      {
        q: 'नफ्याची हमी आहे का?',
        a: 'कोणतेही साधन ती देऊ शकत नाही. Trade Nexus AI तुमचे ट्रेडिंग ऑटोमेट करते आणि संरक्षण देते, पण बाजारात जोखीम असते आणि मागील किंवा बॅकटेस्टचे निकाल भविष्यातील नफ्याची हमी देत नाहीत.',
      },
    ],
  },
  cta: {
    title1: 'शिस्तबद्ध ट्रेडिंग',
    title2: 'ऑटोपायलटवर सुरू करायचे?',
    text: 'प्लॅन निवडा, तुमचे MT5 जोडा, आणि Trade Nexus AI ला तुमच्यासाठी काम करू द्या.',
    choose: 'प्लॅन निवडा',
    signIn: 'साइन इन',
  },
  footer: {
    disclaimer:
      'फॉरेक्स, सोने, इंडेक्स आणि डेरिव्हेटिव्हमधील ट्रेडिंगमध्ये मोठी जोखीम असते आणि ते प्रत्येक गुंतवणूकदारासाठी योग्य नसू शकते. ऑटोमेटेड स्ट्रॅटेजी, AI विश्लेषण आणि बॅकटेस्ट नफ्याची हमी देत नाहीत; मागील कामगिरी भविष्यातील निकालांचे निदर्शक नाही. फक्त गमावणे परवडेल इतक्याच पैशांनी ट्रेड करा.',
    rights: 'सर्व हक्क राखीव.',
  },
  langLabel: 'भाषा',
};



export const MARKETING_COPY: Record<Lang, MarketingCopy> = { en, mr, hi };

export const LANG_OPTIONS: ReadonlyArray<{ id: Lang; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'mr', label: 'मराठी' },
  { id: 'hi', label: 'हिंदी' },
];
