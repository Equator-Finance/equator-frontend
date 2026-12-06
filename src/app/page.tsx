import Link from 'next/link';
import localFont from 'next/font/local';
import ForwardTicket from '@/components/landing/ForwardTicket';
import { MARGIN_RATIO } from '@/lib/terms';

// Self-hosted (OFL, via @fontsource-variable) so builds don't depend on
// fetching Google Fonts, which intermittently failed in CI.
const display = localFont({
  src: '../../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2',
  weight: '400 900',
  variable: '--font-display',
  display: 'swap',
});

const GITHUB = 'https://github.com/Equator-Finance';

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eq-ledger';

function Mark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <line x1="1" y1="16" x2="31" y2="16" stroke="#D99A16" strokeWidth="3" />
    </svg>
  );
}

const STEPS = [
  {
    title: 'Request a quote',
    body: 'The importer enters the payment size, currency and maturity. Liquidity desks see the request in real time.',
  },
  {
    title: 'Desks compete',
    body: 'Desks quote a forward rate. The importer picks the best one, and every other quote is declined automatically.',
  },
  {
    title: 'Both sides post collateral',
    body: `Importer and desk each lock ${MARGIN_RATIO * 100}% of the payment in USDC inside a Soroban escrow contract. Neither side can withdraw it alone.`,
  },
  {
    title: 'The contract settles',
    body: 'At maturity an oracle supplies the market rate. The contract pays out the difference in USDC, with no invoices and no settlement risk.',
  },
];

const CHECKLIST = [
  {
    title: 'Install Freighter',
    body: 'The Stellar wallet used to sign every escrow transaction.',
    href: 'https://www.freighter.app/',
    link: 'Get Freighter',
  },
  {
    title: 'Switch Freighter to Testnet',
    body: 'Equator is in testnet preview. Settings, then Network, then Testnet.',
  },
  {
    title: 'Fund your account',
    body: 'Friendbot sends free testnet XLM to cover transaction fees.',
    href: 'https://lab.stellar.org/account/fund',
    link: 'Open Friendbot',
  },
  {
    title: 'Add the demo USDC trustline',
    body: 'Trust USDC issued by GDKG…WYXF, then ask the Equator team for a test balance.',
  },
];

export default function Home() {
  return (
    <div className={`${display.variable} min-h-screen bg-eq-canvas font-display text-eq-ink antialiased`}>
      <a
        href="#main"
        className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 ${focusRing}`}
      >
        Skip to content
      </a>

      <header className="border-b border-eq-line">
        <nav
          aria-label="Main"
          className="mx-auto flex max-w-[1200px] items-center justify-between gap-6 px-5 py-4 sm:px-8"
        >
          <Link href="/" className={`flex items-center gap-2.5 rounded ${focusRing}`}>
            <Mark className="h-7 w-7 text-eq-ink" />
            <span className="text-lg font-semibold tracking-tight">Equator</span>
          </Link>
          <div className="hidden items-center gap-8 text-[15px] text-eq-muted md:flex">
            <a href="#how-it-works" className={`rounded hover:text-eq-ink ${focusRing}`}>
              How it works
            </a>
            <a href="#importers" className={`rounded hover:text-eq-ink ${focusRing}`}>
              Importers
            </a>
            <a href="#desks" className={`rounded hover:text-eq-ink ${focusRing}`}>
              Liquidity desks
            </a>
            <a href={GITHUB} className={`rounded hover:text-eq-ink ${focusRing}`}>
              GitHub
            </a>
          </div>
          <a
            href="#get-started"
            className={`rounded-lg bg-eq-ink px-4 py-2 text-[15px] font-medium text-white hover:bg-eq-ledger ${focusRing}`}
          >
            Open the app
          </a>
        </nav>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-eq-line bg-white px-3 py-1 text-sm text-eq-muted">
              <span className="h-2 w-2 rounded-full bg-eq-gain" aria-hidden="true" />
              Live on Stellar testnet
            </p>
            <h1 className="mt-6 max-w-[14ch] text-[2.75rem] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[4.25rem]">
              Lock tomorrow&rsquo;s exchange rate today.
            </h1>
            <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-eq-muted">
              Equator lets businesses in emerging markets fix the rate on future dollar payments.
              Importer and liquidity desk both post USDC collateral, and a smart contract settles the
              difference at maturity.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/importer"
                className={`rounded-lg bg-eq-ledger px-6 py-3.5 text-center font-medium text-white hover:bg-eq-ledger-hover ${focusRing}`}
              >
                Hedge a payment
              </Link>
              <Link
                href="/desk"
                className={`rounded-lg border border-eq-line bg-white px-6 py-3.5 text-center font-medium text-eq-ink hover:border-eq-muted ${focusRing}`}
              >
                Quote as a desk
              </Link>
            </div>
          </div>
          <ForwardTicket />
        </section>

        {/* Corridors */}
        <section aria-labelledby="corridors-heading" className="border-y border-eq-line bg-white">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-6 sm:px-8 md:flex-row md:items-center md:justify-between">
            <h2 id="corridors-heading" className="text-[15px] text-eq-muted">
              Corridors open for forwards
            </h2>
            <ul className="flex flex-wrap gap-x-10 gap-y-2 text-lg font-medium">
              <li>Nigerian naira</li>
              <li>Argentine peso</li>
              <li>Colombian peso</li>
              <li>Brazilian real</li>
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          aria-labelledby="how-heading"
          className="mx-auto max-w-[1200px] scroll-mt-8 px-5 py-24 sm:px-8"
        >
          <h2 id="how-heading" className="max-w-[20ch] text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">
            From quote to settlement without a bank in the middle.
          </h2>
          <ol className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-8">
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-[11px] hidden h-[2px] bg-eq-gold md:block"
            />
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative">
                <span className="relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-eq-gold bg-eq-canvas text-xs font-semibold">
                  {i + 1}
                </span>
                <h3 className="mt-5 text-xl font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-eq-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Audiences */}
        <section className="border-t border-eq-line">
          <div className="mx-auto grid max-w-[1200px] md:grid-cols-2">
            <div
              id="importers"
              className="scroll-mt-8 border-b border-eq-line px-5 py-16 sm:px-8 md:border-b-0 md:border-r md:py-20 md:pr-14"
            >
              <h2 className="text-3xl font-semibold tracking-[-0.025em]">For importers</h2>
              <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-eq-muted">
                You owe a supplier dollars in 90 days and earn in local currency. A forward turns that
                open exposure into a known cost.
              </p>
              <ul className="mt-8 space-y-4">
                {[
                  'Budget with a fixed rate instead of guessing where the market will be.',
                  'Get quotes from several desks, not one bank’s take-it-or-leave-it price.',
                  'Settle in USDC. No local currency ever needs to move.',
                ].map((item) => (
                  <li key={item} className="flex gap-3 leading-relaxed">
                    <span className="mt-2.5 h-[2px] w-4 shrink-0 bg-eq-gold" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/importer"
                className={`mt-10 inline-block rounded-lg bg-eq-ledger px-5 py-3 font-medium text-white hover:bg-eq-ledger-hover ${focusRing}`}
              >
                Hedge a payment
              </Link>
            </div>
            <div id="desks" className="scroll-mt-8 px-5 py-16 sm:px-8 md:py-20 md:pl-14">
              <h2 className="text-3xl font-semibold tracking-[-0.025em]">For liquidity desks</h2>
              <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-eq-muted">
                Price emerging-market FX risk for businesses that banks underserve, with collateral
                locked on-chain before you take the trade.
              </p>
              <ul className="mt-8 space-y-4">
                {[
                  'See every request the moment it is posted and quote in seconds.',
                  'Your counterparty’s margin is in escrow, so there is no credit line to manage.',
                  'Earning yield on posted collateral is on the roadmap.',
                ].map((item) => (
                  <li key={item} className="flex gap-3 leading-relaxed">
                    <span className="mt-2.5 h-[2px] w-4 shrink-0 bg-eq-gold" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/desk"
                className={`mt-10 inline-block rounded-lg border border-eq-line bg-white px-5 py-3 font-medium hover:border-eq-muted ${focusRing}`}
              >
                Quote as a desk
              </Link>
            </div>
          </div>
        </section>

        {/* Settlement */}
        <section aria-labelledby="settlement-heading" className="bg-eq-ink text-white">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2
                id="settlement-heading"
                className="max-w-[18ch] text-4xl font-semibold tracking-[-0.03em] sm:text-5xl"
              >
                The payout is arithmetic, not a negotiation.
              </h2>
              <p className="mt-6 max-w-[48ch] text-lg leading-relaxed text-white/70">
                Every forward settles by the same public formula, enforced by the escrow contract. Payouts
                can never exceed the collateral both sides posted.
              </p>
            </div>
            <div className="self-center">
              <p className="text-2xl leading-snug tracking-tight sm:text-3xl">
                Payment &times; (rate at maturity &minus; locked rate) &divide; locked rate
              </p>
              <div className="mt-8 h-[2px] w-full bg-eq-gold" aria-hidden="true" />
              <p className="mt-8 max-w-[52ch] leading-relaxed text-white/70">
                Example: a $100,000 forward locked at 1,550 NGN per USD. At maturity the naira trades at
                1,627.50, so the contract moves $5,000 from the desk&rsquo;s collateral to the importer.
              </p>
            </div>
          </div>
        </section>

        {/* Get started */}
        <section
          id="get-started"
          aria-labelledby="start-heading"
          className="mx-auto max-w-[1200px] scroll-mt-8 px-5 py-24 sm:px-8"
        >
          <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
            <div>
              <h2 id="start-heading" className="text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">
                Try it on testnet.
              </h2>
              <p className="mt-5 max-w-[42ch] text-lg leading-relaxed text-eq-muted">
                Four steps to set up a wallet, then open the side of the trade you want to play. No real
                funds are involved.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-start">
                <Link
                  href="/importer"
                  className={`rounded-lg bg-eq-ledger px-6 py-3.5 text-center font-medium text-white hover:bg-eq-ledger-hover ${focusRing}`}
                >
                  Open the importer portal
                </Link>
                <Link
                  href="/desk"
                  className={`rounded-lg border border-eq-line bg-white px-6 py-3.5 text-center font-medium hover:border-eq-muted ${focusRing}`}
                >
                  Open the desk terminal
                </Link>
              </div>
            </div>
            <ol className="divide-y divide-eq-line border-y border-eq-line">
              {CHECKLIST.map((item, i) => (
                <li key={item.title} className="flex gap-5 py-6">
                  <span className="mt-0.5 text-sm font-semibold text-eq-gold-text">{i + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{item.title}</h3>
                    <p className="mt-1 leading-relaxed text-eq-muted">{item.body}</p>
                    {item.href && (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noreferrer"
                        className={`mt-2 inline-block rounded font-medium text-eq-ledger underline decoration-eq-line underline-offset-4 hover:decoration-eq-ledger ${focusRing}`}
                      >
                        {item.link}
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-eq-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 text-sm text-eq-muted sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <Mark className="h-5 w-5 text-eq-ink" />
            <span>Equator Finance. Testnet preview, not for real funds.</span>
          </div>
          <div className="flex gap-6">
            <a href={`${GITHUB}/equator-contracts`} className={`rounded hover:text-eq-ink ${focusRing}`}>
              Contracts
            </a>
            <a href={`${GITHUB}/equator-backend`} className={`rounded hover:text-eq-ink ${focusRing}`}>
              Backend
            </a>
            <a href={`${GITHUB}/equator-frontend`} className={`rounded hover:text-eq-ink ${focusRing}`}>
              Frontend
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
