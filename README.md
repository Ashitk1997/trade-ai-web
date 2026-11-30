# TradeAI Pro Web

Next.js App Router frontend for TradeAI Pro. All UI, styles, and browser-facing server routes live in this repository.

## Setup

- Node.js 20 or newer and npm 10 or newer

1. Copy `.env.example` to `.env.local` if the API is not at `http://localhost:4000`.
2. Run `npm install` in this directory.
3. Run `npm run dev` to start the web app. Next.js uses port 3000 unless it is occupied.

Run `npm run typecheck` and `npm run build` for validation. The dashboard does not display seeded trading or account data.

The Backtest screen accepts an optional stop-loss distance in price points; leave it blank to use the selected strategy setup. Some strategies use this as a maximum structural stop, while the challenge plan has a fixed stop. This does not change auto-trade settings, and past results do not guarantee future profit.

## Mobile app (PWA)

TradeAI Pro installs as a **Progressive Web App** — no separate app store build required.

- **Android / Chrome:** open the site → Install banner or browser menu → *Install app*.
- **iPhone:** Safari → Share → *Add to Home Screen* (full-screen, bottom tab bar included).

Desktop keeps the sidebar layout; viewports under 760px use the bottom tab bar (Home, Accounts, Auto, Forex Algo, More). Forex Algo has sticky **Save / Scan** on mobile.

For API calls from a phone on your LAN, set `WEB_ORIGIN` and ensure the phone can reach the API URL configured in `.env.local`.