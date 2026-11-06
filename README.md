# TradeAI Pro Web

Next.js App Router frontend for TradeAI Pro. All UI, styles, and browser-facing server routes live in this repository.

## Setup

- Node.js 20 or newer and npm 10 or newer

1. Copy `.env.example` to `.env.local` if the API is not at `http://localhost:4000`.
2. Run `npm install` in this directory.
3. Run `npm run dev` to start the web app. Next.js uses port 3000 unless it is occupied.

Run `npm run typecheck` and `npm run build` for validation. The dashboard does not display seeded trading or account data.