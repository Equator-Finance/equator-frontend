'use client';

import { useId, useMemo, useState } from 'react';
import { MARGIN_RATIO } from '@/lib/terms';

interface Corridor {
  pair: string;
  code: string;
  currency: string;
  strike: number;
  decimals: number;
  seed: number;
}

// Illustrative locked rates for the corridors the escrow allowlists on testnet.
const CORRIDORS: Corridor[] = [
  { pair: 'NGN/USD', code: 'NGN', currency: 'naira', strike: 1550, decimals: 2, seed: 7 },
  { pair: 'ARS/USD', code: 'ARS', currency: 'peso', strike: 950, decimals: 2, seed: 19 },
  { pair: 'COP/USD', code: 'COP', currency: 'peso', strike: 4100, decimals: 0, seed: 31 },
  { pair: 'BRL/USD', code: 'BRL', currency: 'real', strike: 5.6, decimals: 3, seed: 43 },
];

const NOTIONALS = [50_000, 100_000, 250_000, 1_000_000];
const POINTS = 48;

const usd = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const rate = (n: number, decimals: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** Deterministic wobble so each corridor has its own believable rate path. */
function ratePath(seed: number, strike: number, settlement: number): number[] {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647 - 0.5;
  };
  const walk: number[] = [0];
  for (let i = 1; i < POINTS; i++) walk.push(walk[i - 1] + rand() * 0.018);
  // Bend the walk so it starts at the strike and ends at the chosen settlement rate.
  const end = walk[POINTS - 1];
  const target = settlement / strike - 1;
  return walk.map((w, i) => strike * (1 + w + ((target - end) * i) / (POINTS - 1)));
}

/** Same formula as settlement_payouts in the escrow contract, clamped to posted collateral. */
function payouts(notional: number, strike: number, settlement: number) {
  const margin = notional * MARGIN_RATIO;
  const pool = margin * 2;
  const delta = (notional * (settlement - strike)) / strike;
  const importer = Math.min(Math.max(margin + delta, 0), pool);
  return { margin, pool, delta, importer, desk: pool - importer, capped: Math.abs(delta) >= margin };
}

export default function ForwardTicket() {
  const [corridorIndex, setCorridorIndex] = useState(0);
  const [notional, setNotional] = useState(100_000);
  const [move, setMove] = useState(8); // % change in the rate by maturity
  const sliderId = useId();

  const corridor = CORRIDORS[corridorIndex];
  const settlement = corridor.strike * (1 + move / 100);
  const result = payouts(notional, corridor.strike, settlement);

  const chart = useMemo(() => {
    const path = ratePath(corridor.seed, corridor.strike, settlement);
    const lo = Math.min(...path, corridor.strike) * 0.995;
    const hi = Math.max(...path, corridor.strike) * 1.005;
    const W = 400;
    const H = 150;
    const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
    const d = path
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (POINTS - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`)
      .join(' ');
    return { d, strikeY: y(corridor.strike), endY: y(path[POINTS - 1]), W, H };
  }, [corridor, settlement]);

  const weakened = move > 0;
  const importerShare = (result.importer / result.pool) * 100;

  return (
    <section
      aria-label="Forward contract simulator"
      className="rounded-2xl border border-eq-line bg-white shadow-[0_1px_0_rgba(14,28,25,0.04),0_24px_48px_-24px_rgba(11,74,58,0.25)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-eq-line px-5 py-4 sm:px-6">
        <div role="group" aria-label="Currency corridor" className="grid w-full grid-cols-4 gap-1 rounded-lg bg-eq-mist p-1 sm:flex sm:w-auto">
          {CORRIDORS.map((c, i) => (
            <button
              key={c.pair}
              aria-pressed={i === corridorIndex}
              onClick={() => setCorridorIndex(i)}
              className={`rounded-md px-1.5 py-1.5 text-[13px] font-medium sm:px-2.5 sm:text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eq-ledger ${
                i === corridorIndex ? 'bg-white text-eq-ink shadow-sm' : 'text-eq-muted hover:text-eq-ink'
              }`}
            >
              {c.pair}
            </button>
          ))}
        </div>
        <span className="text-sm text-eq-muted">90-day forward</span>
      </div>

      <div className="px-5 pt-5 sm:px-6">
        <p className="text-sm text-eq-muted">Locked rate</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-eq-ink">
          {rate(corridor.strike, corridor.decimals)}
          <span className="ml-2 text-base font-normal text-eq-muted">{corridor.code} per USD</span>
        </p>

        <svg
          viewBox={`0 0 ${chart.W} ${chart.H}`}
          className="mt-4 h-36 w-full overflow-visible"
          role="img"
          aria-label={`Market rate moves ${move > 0 ? 'up' : 'down'} ${Math.abs(move)}% while the locked rate stays at ${rate(corridor.strike, corridor.decimals)}`}
        >
          <path
            key={`${corridor.pair}-path`}
            d={chart.d}
            pathLength={1}
            fill="none"
            stroke="#0E1C19"
            strokeWidth={1.75}
            strokeLinejoin="round"
            className="eq-path-draw"
          />
          <line
            x1={0}
            x2={chart.W}
            y1={chart.strikeY}
            y2={chart.strikeY}
            stroke="#D99A16"
            strokeWidth={2.5}
            className="eq-line-extend"
          />
          <circle cx={chart.W} cy={chart.endY} r={4} fill="#0E1C19" />
        </svg>
        <div className="mt-1 flex justify-between text-xs text-eq-muted">
          <span>Today</span>
          <span>Maturity</span>
        </div>
      </div>

      <div className="mt-5 space-y-5 border-t border-eq-line px-5 py-5 sm:px-6">
        <div>
          <p className="text-sm text-eq-muted">Payment to hedge</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {NOTIONALS.map((n) => (
              <button
                key={n}
                onClick={() => setNotional(n)}
                aria-pressed={n === notional}
                className={`rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eq-ledger ${
                  n === notional
                    ? 'border-eq-ink bg-eq-ink text-white'
                    : 'border-eq-line text-eq-ink hover:border-eq-muted'
                }`}
              >
                {usd(n)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor={sliderId} className="text-sm text-eq-muted">
              Rate at maturity
            </label>
            <span className="text-sm font-medium text-eq-ink">
              {rate(settlement, corridor.decimals)} ({move > 0 ? '+' : ''}
              {move}%)
            </span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={-15}
            max={25}
            step={1}
            value={move}
            aria-valuetext={`${rate(settlement, corridor.decimals)} ${corridor.code} per USD, ${move > 0 ? 'up' : move < 0 ? 'down' : 'unchanged'} ${Math.abs(move)}%`}
            onChange={(e) => setMove(Number(e.target.value))}
            className="mt-2 w-full accent-eq-ledger"
          />
        </div>

        <div className="rounded-xl bg-eq-canvas p-4">
          <p className="text-[15px] leading-relaxed text-eq-ink">
            {move === 0
              ? `The rate held. Both sides get their ${usd(result.margin)} collateral back.`
              : weakened
                ? `The ${corridor.currency} weakened ${move}%. The contract pays the importer ${usd(result.importer - result.margin)} from the desk's collateral${result.capped ? ', capped at what the desk posted' : ''}.`
                : `The ${corridor.currency} strengthened ${Math.abs(move)}%. The desk receives ${usd(result.desk - result.margin)} from the importer's collateral${result.capped ? ', capped at what the importer posted' : ''}.`}
          </p>
          <div
            className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-eq-line"
            aria-hidden="true"
          >
            <div className="bg-eq-gain transition-[width] duration-300" style={{ width: `${importerShare}%` }} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-eq-muted">Importer receives</dt>
              <dd className="font-semibold text-eq-ink">{usd(result.importer)}</dd>
            </div>
            <div className="text-right">
              <dt className="text-eq-muted">Desk receives</dt>
              <dd className="font-semibold text-eq-ink">{usd(result.desk)}</dd>
            </div>
          </dl>
        </div>
        <p className="text-xs leading-relaxed text-eq-muted">
          Each side posts {MARGIN_RATIO * 100}% of the payment in USDC. Rates shown are illustrative.
        </p>
      </div>
    </section>
  );
}
