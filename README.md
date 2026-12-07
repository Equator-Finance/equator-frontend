# Equator Finance: Web Application (`equator-frontend`)

> **What is Equator Finance?**  
> Equator Finance is a decentralized B2B FX Forward Protocol built on Stellar (Soroban) for emerging markets. It allows corporate importers and OTC liquidity desks to trustlessly lock in future exchange rates using USDC-settled Non-Deliverable Forwards (NDFs), while routing idle collateral into decentralized yield venues to significantly offset hedging costs.
>
> **Role of this repository:** This repository houses the front-end user interface, providing a clean CFO portal for corporate importers to hedge FX risk and a professional trading terminal for OTC desks to quote rates.

📖 **Central Protocol Overview:** For the master architecture, protocol vision, and multi-repo roadmap, see the [Equator Finance Master Readme](https://github.com/Equator-Finance/.github).

---

## 🟢 Live Demo (Stellar testnet)

* **Landing page:** [equatorfinance.vercel.app](https://equatorfinance.vercel.app)
* **Importer portal:** [/importer](https://equatorfinance.vercel.app/importer): request quotes, compare desks, accept and deposit margin, track forwards read from the chain.
* **Desk terminal:** [/desk](https://equatorfinance.vercel.app/desk): see incoming requests live, quote a rate, and fund collateral on trades you win.

You need [Freighter](https://www.freighter.app) set to Testnet and a wallet holding the demo USDC. See `scripts/demo-wallet.sh` in [`equator-backend`](https://github.com/Equator-Finance/equator-backend#-testnet-demo-deployment).

---

## 🎯 Repository Scope & Overview

`equator-frontend` delivers an institutional-grade web application tailored for two distinct user personas:
1. **Corporate Importers (Importer portal):** Create RFQs, compare desk quotes, and view active FX hedges.
2. **OTC Market Makers (Desk terminal):** View incoming RFQ flow, quote rates, and fund collateral.

### Tech Stack:
* **Framework:** Next.js 14 (App Router), React 18
* **Language:** TypeScript
* **Styling:** Tailwind CSS with the `eq-*` design tokens (see below) and Schibsted Grotesk, self-hosted via `@fontsource-variable/schibsted-grotesk`
* **Wallet:** `@stellar/freighter-api` (Albedo and WalletConnect are planned)
* **Stellar Integration:** `@stellar/stellar-sdk` (Soroban transaction building, simulation and reads)
* **Realtime:** `socket.io-client` connected to the backend's `/rfq` namespace

---

## 🏗 Frontend Architecture

```mermaid
graph TD
    subgraph Pages ["Next.js App Router"]
        Landing["/\n(Landing page & forward ticket simulator)"]
        ImporterPortal["/importer\n(RFQ form, quotes, forward contracts)"]
        DeskTerminal["/desk\n(Incoming requests, quoting, won trades)"]
    end

    subgraph Lib ["src/lib"]
        Wallet["useWallet / freighter.ts\n(Freighter connection & signing)"]
        Socket["socket.ts\n(Socket.IO /rfq client, authenticate-then-load)"]
        Escrow["escrow.ts\n(create_forward, fund_desk_margin, get_forward)"]
    end

    subgraph External ["External"]
        Backend["equator-backend\n(RFQ gateway)"]
        Soroban["Soroban RPC\n(Escrow contract)"]
        Freighter["Freighter extension"]
    end

    ImporterPortal --> Wallet
    DeskTerminal --> Wallet
    ImporterPortal --> Socket
    DeskTerminal --> Socket
    ImporterPortal --> Escrow
    DeskTerminal --> Escrow
    Wallet <--> Freighter
    Socket <--> Backend
    Escrow <--> Soroban
```

---

## 🛠 Project Structure

```text
equator-frontend/
├── src/
│   ├── app/
│   │   ├── page.tsx           # Landing page
│   │   ├── importer/page.tsx  # Importer portal
│   │   ├── desk/page.tsx      # Desk terminal
│   │   ├── layout.tsx         # Font, metadata, global shell
│   │   └── globals.css
│   ├── components/
│   │   ├── AppShell.tsx       # Header, workspace switcher, wallet & live status
│   │   ├── ui.tsx             # Button, Panel, Field, StatusBadge, Notice, TxLink…
│   │   ├── Mark.tsx           # Logo
│   │   └── landing/ForwardTicket.tsx
│   └── lib/
│       ├── escrow.ts          # Escrow calls: create_forward, fund_desk_margin, get_forward
│       ├── socket.ts          # RFQ socket client
│       ├── freighter.ts       # Freighter connection helpers
│       ├── useWallet.ts       # Wallet connection hook
│       ├── terms.ts           # MARGIN_RATIO (10%)
│       ├── validation.ts      # Form limits & parsing
│       ├── dashboard.ts       # Known contracts, on-chain forward loading, live event types
│       └── stellar.ts         # Network constants & formatting
├── .env.local.example
└── README.md
```

---

## ⚙️ Running Locally

```bash
cp .env.local.example .env.local   # set NEXT_PUBLIC_ESCROW_CONTRACT_ID
npm install
npm run dev                        # http://localhost:3000
npm run build && npm run lint
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | Base URL of `equator-backend` (Socket.IO). |
| `NEXT_PUBLIC_SOROBAN_RPC_URL` | Soroban RPC endpoint. |
| `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE` | Network passphrase (Testnet by default). |
| `NEXT_PUBLIC_ESCROW_CONTRACT_ID` | Deployed escrow contract. The USDC token and oracle are read from the contract, so they need no variables. |

`NEXT_PUBLIC_*` values are inlined at build time, and only when read as literal `process.env.NAME` expressions, so a change needs a rebuild.

### Deployment

The app is hosted on **Vercel** (project `equatorfinance`, domain [equatorfinance.vercel.app](https://equatorfinance.vercel.app)). `vercel.json` pins the Next.js framework preset. The four variables above are set for Production and Preview in the Vercel project settings; after changing one, redeploy. With the GitHub integration connected, every push to `main` deploys to production and every PR gets a preview URL. Without it, deploy from this folder with `vercel deploy --prod`. The backend stays on Render.

---

## 🎨 Design System

Tokens live in `tailwind.config.js` under `eq-*`:

| Token | Hex | Use |
| --- | --- | --- |
| `eq-canvas` | `#F4F6F3` | Page background |
| `eq-mist` | `#E6EBE5` | Segmented controls, quiet fills |
| `eq-line` | `#CFD6CE` | Borders and dividers |
| `eq-ink` | `#0E1C19` | Text |
| `eq-muted` | `#56645F` | Secondary text |
| `eq-ledger` / `eq-ledger-hover` | `#0B4A3A` / `#0F5E4A` | Primary actions, focus rings |
| `eq-gold` / `eq-gold-text` | `#D99A16` / `#8A5E00` | Highlights such as "Best rate" |
| `eq-gain` | `#1F9D63` | Live and positive states |

Build dashboards from the primitives in `src/components/ui.tsx` rather than raw markup, so focus states, status tones and table spacing stay consistent.

---

## 🚀 Development Phases

### Phase 1: CFO Portal & OTC Trading Terminal
* **Goal:** Deliver an intuitive UI for negotiating RFQs, connecting wallets, and managing USDC escrow contracts.
* **Key Tasks & Deliverables:**
  * **Wallet Integration:** ✅ Integrate `@stellar/freighter-api` and `@stellar/stellar-sdk` for seamless transaction signing.
  * **Importer RFQ Wizard:** ✅ Interactive form for CFOs to select currency pairs (e.g., NGN/USD), notional amount, and maturity duration (30/60/90 days).
  * **OTC Desk Terminal:** ✅ Orderbook UI for desks to view open RFQs, set forward rates, and approve margin locking.
  * **Active Hedge Dashboard:** ✅ Forward contracts read from the escrow (pair, notional, strike, desk, status, transaction). A settlement countdown is still to come.

### Phase 2: Yield & Risk Analytics Dashboard
* **Goal:** Visualize the financial benefits of yield rehypothecation and position safety.
* **Key Tasks & Deliverables:**
  * **Yield Accrual Widget:** Display real-time interest earned on escrowed USDC via integrated yield venues, showing effective cost reduction.
  * **Margin Health Barometer:** Visual indicators showing collateral health, variation margin requirements, and liquidation alert banners.
  * **Oracle Feed Charts:** Historical vs. live exchange rate charts integrated into the trading view.

### Phase 3: Fiat Anchor Integration & Institutional Suite
* **Goal:** Enable direct local bank account integration and multi-user corporate controls.
* **Key Tasks & Deliverables:**
  * **SEP-24/SEP-31 Anchor Widget:** Embedded modal connecting to Stellar anchors (e.g. Yellow Card, MoneyGram) for direct bank-to-USDC funding.
  * **Multi-User Corporate Governance:** Team role management (Initiator, Approver, Treasury Officer) for corporate CFO workflows.
  * **Audit & Tax Export:** One-click CSV/PDF export of settled hedges for corporate accounting and tax reporting.
