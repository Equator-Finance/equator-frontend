'use client';

import { useState, useEffect } from 'react';
import { formatCurrency } from '@/lib/stellar';
import { useWallet } from '@/lib/useWallet';
import AppShell from '@/components/AppShell';
import {
  Address,
  Button,
  EmptyState,
  Field,
  Notice,
  Panel,
  StatusBadge,
  Tone,
  TxLink,
  focusRing,
  inputClass,
  tableCell,
  tableHead,
} from '@/components/ui';
import { emitRfqEvent, getRfqSocket, identifyRfqSocket, useRfqSocketConnected } from '@/lib/socket';
import {
  NOTIONAL_MAX_USD,
  NOTIONAL_MIN_USD,
  parseNumericInput,
  validateMaturityDays,
  validateNotional,
} from '@/lib/validation';
import { createForwardOnChain, ForwardStatus, ForwardSummary, MARGIN_RATIO } from '@/lib/escrow';
import {
  ForwardActivatedEvent,
  ForwardSettledEvent,
  loadForwardsForAddress,
  loadKnownContracts,
  mergeByKey,
  rememberContract,
} from '@/lib/dashboard';

interface Quote {
  id: string;
  rfqId: string;
  deskAddress: string;
  strikeRate: number;
  premiumPercent: number;
  deskMarginUsd: number;
  status: string;
}

interface RFQItem {
  id: string;
  importerAddress: string;
  currencyPair: string;
  notionalUsd: number;
  maturityDays: number;
  status: string;
  quotes: Quote[];
}

interface ActiveHedge {
  id: string;
  pair: string;
  notional: number;
  strikeRate: number;
  desk: string | null;
  status: ForwardStatus;
  txHash?: string;
}

const HEDGE_STATUS: Record<ForwardStatus, { label: string; tone: Tone }> = {
  CREATED: { label: 'Waiting for desk funding', tone: 'pending' },
  FUNDED: { label: 'Active', tone: 'good' },
  ACTIVE: { label: 'Active', tone: 'good' },
  SETTLED: { label: 'Settled', tone: 'neutral' },
  DEFAULTED: { label: 'Defaulted', tone: 'bad' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

const CURRENCY_PAIRS = [
  { value: 'NGN/USD', label: 'Nigerian naira (NGN/USD)' },
  { value: 'ARS/USD', label: 'Argentine peso (ARS/USD)' },
  { value: 'COP/USD', label: 'Colombian peso (COP/USD)' },
  { value: 'BRL/USD', label: 'Brazilian real (BRL/USD)' },
];

const formatRate = (n: number | string) =>
  Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });

/** RFQ states that still belong in the "pending" list. */
const PENDING_RFQ_STATUSES = new Set(['OPEN', 'QUOTED']);

/** An RFQ whose quote was accepted but whose on-chain escrow hasn't been created yet. */
const isAwaitingEscrow = (rfq: RFQItem) => rfq.status === 'ACCEPTED';

function toHedge(f: ForwardSummary): ActiveHedge {
  return {
    id: f.contractId,
    pair: f.currencyPair,
    notional: f.notionalUsd,
    strikeRate: f.strikeRate,
    desk: f.marketMaker,
    status: f.status,
    txHash: f.txHash,
  };
}

export default function ImporterPortal() {
  const { walletAddress, isConnecting, connectError, clearConnectError, connect } = useWallet();
  const [currencyPair, setCurrencyPair] = useState('NGN/USD');
  const [notional, setNotional] = useState<number | ''>(100000);
  const [duration, setDuration] = useState(90);

  const [rfqs, setRfqs] = useState<RFQItem[]>([]);
  const [activeHedges, setActiveHedges] = useState<ActiveHedge[]>([]);
  const [pendingQuoteId, setPendingQuoteId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [isLoadingRfqs, setIsLoadingRfqs] = useState(false);
  const [isLoadingHedges, setIsLoadingHedges] = useState(false);
  const socketConnected = useRfqSocketConnected();

  const notionalError = validateNotional(notional);
  const rfqFormError = notionalError ?? validateMaturityDays(duration);
  const canBroadcast = Boolean(walletAddress) && !rfqFormError && !isBroadcasting;

  // Restore the dashboard after a refresh: this wallet's RFQs from the RFQ
  // server, and its forwards read from Soroban.
  useEffect(() => {
    if (!walletAddress) return;
    let cancelled = false;
    setIsLoadingRfqs(true);
    setIsLoadingHedges(true);

    // Identify first (and wait for the ack) so the gateway returns every quote on our RFQs.
    identifyRfqSocket(walletAddress, 'IMPORTER')
      .then(() => emitRfqEvent<RFQItem[]>('get_open_rfqs', {}))
      .then((all) => {
        if (cancelled || !Array.isArray(all)) return;
        const escrowedRfqIds = new Set(loadKnownContracts(walletAddress).map((c) => c.rfqId));
        const mine = all.filter(
          (r) =>
            r.importerAddress === walletAddress &&
            (PENDING_RFQ_STATUSES.has(r.status) ||
              (isAwaitingEscrow(r) && !escrowedRfqIds.has(r.id))),
        );
        setRfqs((prev) => mergeByKey(mine, prev, (r) => r.id));
      })
      .catch((error) => {
        console.error('Failed to load RFQs:', error);
        if (!cancelled) setErrorMessage('Could not load your pending RFQs from the RFQ server.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRfqs(false);
      });

    loadForwardsForAddress(walletAddress)
      .then((forwards) => {
        if (cancelled) return;
        const hedges = forwards.filter((f) => f.importer === walletAddress).map(toHedge);
        setActiveHedges((prev) => mergeByKey(hedges, prev, (h) => h.id));
      })
      .catch((error) => {
        console.error('Failed to load forward contracts:', error);
        if (!cancelled) setErrorMessage('Could not load your existing forward contracts.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingHedges(false);
      });

    return () => {
      cancelled = true;
    };
  }, [walletAddress]);

  useEffect(() => {
    const socket = getRfqSocket();

    const onQuoteBroadcast = (data: { rfq: RFQItem; quote: Quote }) => {
      setRfqs((prev) =>
        prev.map((item) => (item.id === data.rfq.id ? data.rfq : item))
      );
    };

    // Keep the RFQ (now ACCEPTED) until its escrow is created, so a failed or
    // abandoned deposit can be retried. It is removed once the escrow exists.
    const onContractMatched = (data: { rfq: RFQItem; acceptedQuote: Quote }) => {
      setRfqs((prev) => prev.map((item) => (item.id === data.rfq.id ? data.rfq : item)));
    };

    const onForwardActivated = (data: ForwardActivatedEvent) => {
      setActiveHedges((prev) =>
        prev.map<ActiveHedge>((h) =>
          h.id === String(data.contractId)
            ? { ...h, status: 'ACTIVE', desk: data.marketMaker }
            : h,
        ),
      );
    };

    const onForwardSettled = (data: ForwardSettledEvent) => {
      setActiveHedges((prev) =>
        prev.map<ActiveHedge>((h) =>
          h.id === String(data.contractId) ? { ...h, status: 'SETTLED' } : h,
        ),
      );
    };

    socket.on('quote_broadcast', onQuoteBroadcast);
    socket.on('contract_matched', onContractMatched);
    socket.on('forward_activated', onForwardActivated);
    socket.on('forward_settled', onForwardSettled);

    return () => {
      socket.off('quote_broadcast', onQuoteBroadcast);
      socket.off('contract_matched', onContractMatched);
      socket.off('forward_activated', onForwardActivated);
      socket.off('forward_settled', onForwardSettled);
    };
  }, []);

  const handleBroadcastRfq = async () => {
    if (!walletAddress) {
      setErrorMessage('Connect your Freighter wallet before broadcasting an RFQ.');
      return;
    }
    if (rfqFormError || notional === '') return;

    setErrorMessage(null);
    setIsBroadcasting(true);
    try {
      const res = await emitRfqEvent<{ rfq?: RFQItem }>('submit_rfq', {
        importerAddress: walletAddress,
        currencyPair,
        notionalUsd: notional,
        maturityDays: duration,
      });
      const newRfq = res.rfq;
      if (newRfq) setRfqs((prev) => [newRfq, ...prev]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to broadcast RFQ.');
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleAcceptQuote = async (rfq: RFQItem, quote: Quote) => {
    if (!walletAddress) {
      setErrorMessage('Connect your Freighter wallet before accepting a quote.');
      return;
    }

    setErrorMessage(null);
    setPendingQuoteId(quote.id);

    const socket = getRfqSocket();
    // An already-accepted RFQ (restored after a refresh) only needs its escrow.
    // Otherwise the backend must confirm the accept (ownership, state, no lost
    // race) before any margin is locked on-chain.
    if (!isAwaitingEscrow(rfq)) {
      try {
        const res = await emitRfqEvent<{ result?: { rfq?: RFQItem } }>('accept_quote', {
          rfqId: rfq.id,
          quoteId: quote.id,
        });
        const accepted = res.result?.rfq ?? { ...rfq, status: 'ACCEPTED' };
        // Keep it as ACCEPTED so a failed escrow can be retried without re-accepting.
        setRfqs((prev) => prev.map((item) => (item.id === rfq.id ? accepted : item)));
      } catch (error) {
        console.error('Failed to accept quote:', error);
        setErrorMessage(error instanceof Error ? error.message : 'Failed to accept the quote.');
        setPendingQuoteId(null);
        return;
      }
    }

    try {
      // The backend sends decimals as strings.
      const notionalUsd = Number(rfq.notionalUsd);
      const strikeRate = Number(quote.strikeRate);
      const importerMarginUsd = Math.round(notionalUsd * MARGIN_RATIO);
      const { txHash, contractId } = await createForwardOnChain({
        importerPublicKey: walletAddress,
        currencyPair: rfq.currencyPair,
        notionalUsd,
        strikeRate,
        importerMarginUsd,
        maturityDays: rfq.maturityDays,
      });

      rememberContract(walletAddress, { contractId, rfqId: rfq.id, quoteId: quote.id, txHash });
      setRfqs((prev) => prev.filter((item) => item.id !== rfq.id));

      setActiveHedges((prev) => [
        ...prev.filter((h) => h.id !== contractId),
        {
          id: contractId,
          pair: rfq.currencyPair,
          notional: notionalUsd,
          strikeRate,
          desk: quote.deskAddress,
          status: 'CREATED',
          txHash,
        },
      ]);

      socket.emit('escrow_created', {
        rfqId: rfq.id,
        quoteId: quote.id,
        contractId,
        txHash,
        deskMarginUsd: quote.deskMarginUsd,
      });
    } catch (error) {
      console.error('Failed to create on-chain escrow:', error);
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to create on-chain escrow.',
      );
    } finally {
      setPendingQuoteId(null);
    }
  };

  const collateral = notional === '' || notionalError ? null : Math.round(notional * MARGIN_RATIO);

  return (
    <AppShell
      active="/importer"
      title="Importer portal"
      description="Request forward quotes from liquidity desks and lock the exchange rate on a future dollar payment."
      walletAddress={walletAddress}
      walletLabel="Importer"
      isConnecting={isConnecting}
      onConnect={connect}
      socketConnected={socketConnected}
    >
      <div className="space-y-6">
        {(connectError || errorMessage) && (
          <div className="space-y-3">
            {connectError && (
              <Notice tone="error" onDismiss={clearConnectError}>
                {connectError}
              </Notice>
            )}
            {errorMessage && (
              <Notice tone="error" onDismiss={() => setErrorMessage(null)}>
                {errorMessage}
              </Notice>
            )}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
          <Panel title="Request a quote" description="Desks see your request the moment you send it.">
            <form
              className="space-y-5 px-5 py-5 sm:px-6"
              onSubmit={(e) => {
                e.preventDefault();
                handleBroadcastRfq();
              }}
            >
              <Field label="Currency" htmlFor="rfq-pair">
                <select
                  id="rfq-pair"
                  value={currencyPair}
                  onChange={(e) => setCurrencyPair(e.target.value)}
                  className={inputClass()}
                >
                  {CURRENCY_PAIRS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Payment amount (USDC)"
                htmlFor="rfq-notional"
                error={notionalError}
                hint={notional !== '' ? `${formatCurrency(notional)} due to your supplier` : undefined}
              >
                <input
                  id="rfq-notional"
                  type="number"
                  inputMode="numeric"
                  value={notional}
                  min={NOTIONAL_MIN_USD}
                  max={NOTIONAL_MAX_USD}
                  step={1}
                  required
                  aria-invalid={Boolean(notionalError)}
                  aria-describedby={notionalError ? 'rfq-notional-error' : undefined}
                  onChange={(e) => setNotional(parseNumericInput(e.target.value))}
                  className={inputClass(Boolean(notionalError))}
                />
              </Field>

              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-eq-ink">Pay in</legend>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-eq-mist p-1">
                  {[30, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDuration(d)}
                      aria-pressed={duration === d}
                      className={`rounded-md py-2 text-sm font-medium transition-colors ${focusRing} ${
                        duration === d ? 'bg-white text-eq-ink shadow-sm' : 'text-eq-muted hover:text-eq-ink'
                      }`}
                    >
                      {d} days
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="rounded-xl bg-eq-canvas px-4 py-3 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-eq-muted">Collateral you’ll lock</span>
                  <span className="font-semibold">{collateral === null ? 'None yet' : `${formatCurrency(collateral)} USDC`}</span>
                </div>
                <p className="mt-1 text-eq-muted">
                  {MARGIN_RATIO * 100}% of the payment, deposited when you accept a quote.
                </p>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={!canBroadcast}>
                {isBroadcasting ? 'Sending request…' : 'Request quotes'}
              </Button>
              {!walletAddress && (
                <p className="text-center text-sm text-eq-muted">Connect your wallet to request quotes.</p>
              )}
            </form>
          </Panel>

          <Panel
            title="Quotes"
            description="Accepting a quote deposits your collateral and creates the forward on-chain."
          >
            {rfqs.length === 0 ? (
              <EmptyState title={isLoadingRfqs ? 'Loading your requests…' : 'No open requests'}>
                {isLoadingRfqs
                  ? undefined
                  : 'Send a request and quotes from liquidity desks will appear here as they arrive.'}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-eq-line">
                {rfqs.map((rfq) => {
                  const awaitingEscrow = isAwaitingEscrow(rfq);
                  const quotes = rfq.quotes.filter((q) => !awaitingEscrow || q.status === 'ACCEPTED');
                  const bestRate = quotes.length > 1 ? Math.min(...quotes.map((q) => Number(q.strikeRate))) : null;
                  return (
                    <li key={rfq.id} className="px-5 py-5 sm:px-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold">{rfq.currencyPair}</p>
                          <p className="text-sm text-eq-muted">
                            {formatCurrency(Number(rfq.notionalUsd))} in {rfq.maturityDays} days
                          </p>
                        </div>
                        {awaitingEscrow ? (
                          <StatusBadge tone="action">Accepted, deposit pending</StatusBadge>
                        ) : rfq.quotes.length === 0 ? (
                          <StatusBadge tone="pending">Waiting for quotes</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">
                            {rfq.quotes.length} {rfq.quotes.length === 1 ? 'quote' : 'quotes'}
                          </StatusBadge>
                        )}
                      </div>

                      {awaitingEscrow && (
                        <p className="mt-3 text-sm text-eq-muted">
                          Your acceptance is recorded. Deposit your collateral to create the forward on-chain.
                        </p>
                      )}

                      {quotes.length > 0 && (
                        <ul className="mt-4 divide-y divide-eq-line rounded-xl border border-eq-line sm:hidden">
                          {quotes.map((quote) => (
                            <li key={quote.id} className="space-y-3 px-4 py-3">
                              <div className="flex items-baseline justify-between gap-3">
                                <span className="text-lg font-semibold">{formatRate(quote.strikeRate)}</span>
                                {bestRate !== null && Number(quote.strikeRate) === bestRate && (
                                  <span className="whitespace-nowrap rounded bg-eq-gold/15 px-1.5 py-0.5 text-xs font-medium text-eq-gold-text">
                                    Best rate
                                  </span>
                                )}
                              </div>
                              <dl className="grid grid-cols-3 gap-2 text-sm">
                                <div>
                                  <dt className="text-eq-muted">Desk</dt>
                                  <dd><Address value={quote.deskAddress} /></dd>
                                </div>
                                <div>
                                  <dt className="text-eq-muted">Premium</dt>
                                  <dd>{Number(quote.premiumPercent)}%</dd>
                                </div>
                                <div>
                                  <dt className="text-eq-muted">Desk collateral</dt>
                                  <dd>{formatCurrency(Number(quote.deskMarginUsd))}</dd>
                                </div>
                              </dl>
                              <Button
                                className="w-full"
                                onClick={() => handleAcceptQuote(rfq, quote)}
                                disabled={pendingQuoteId !== null}
                              >
                                {pendingQuoteId === quote.id
                                  ? 'Depositing…'
                                  : awaitingEscrow
                                    ? 'Deposit collateral'
                                    : 'Accept and deposit'}
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {quotes.length > 0 && (
                        <div className="mt-4 relative hidden overflow-x-auto rounded-xl border border-eq-line sm:block">
                          <table className="w-full text-sm">
                            <thead className={tableHead}>
                              <tr>
                                <th scope="col" className="px-4 py-2.5 font-medium">Desk</th>
                                <th scope="col" className="px-4 py-2.5 font-medium">Rate</th>
                                <th scope="col" className="px-4 py-2.5 font-medium">Premium</th>
                                <th scope="col" className="px-4 py-2.5 font-medium">Desk collateral</th>
                                <th scope="col" className="px-4 py-2.5"><span className="sr-only">Action</span></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-eq-line">
                              {quotes.map((quote) => (
                                <tr key={quote.id}>
                                  <td className="px-4 py-3">
                                    <Address value={quote.deskAddress} />
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="font-semibold">{formatRate(quote.strikeRate)}</span>
                                    {bestRate !== null && Number(quote.strikeRate) === bestRate && (
                                      <span className="ml-2 whitespace-nowrap rounded bg-eq-gold/15 px-1.5 py-0.5 text-xs font-medium text-eq-gold-text">
                                        Best rate
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-eq-muted">{Number(quote.premiumPercent)}%</td>
                                  <td className="px-4 py-3 text-eq-muted">{formatCurrency(Number(quote.deskMarginUsd))}</td>
                                  <td className="px-4 py-3 text-right">
                                    <Button
                                      size="sm"
                                      onClick={() => handleAcceptQuote(rfq, quote)}
                                      disabled={pendingQuoteId !== null}
                                    >
                                      {pendingQuoteId === quote.id
                                        ? 'Depositing…'
                                        : awaitingEscrow
                                          ? 'Deposit collateral'
                                          : 'Accept and deposit'}
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Your forward contracts" description="Read directly from the escrow contract on Stellar.">
          {activeHedges.length === 0 ? (
            <EmptyState title={isLoadingHedges ? 'Loading your contracts…' : 'No forward contracts yet'}>
              {isLoadingHedges ? undefined : 'Accept a quote and your forward will appear here once it is on-chain.'}
            </EmptyState>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full text-sm">
                <thead className={tableHead}>
                  <tr>
                    <th scope="col" className={`${tableCell} font-medium`}>Contract</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Currency</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Amount</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Locked rate</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Desk</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Status</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Transaction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-eq-line">
                  {activeHedges.map((hedge) => {
                    const status = HEDGE_STATUS[hedge.status] ?? { label: hedge.status, tone: 'neutral' as Tone };
                    return (
                      <tr key={hedge.id}>
                        <td className={`${tableCell} font-medium`}>#{hedge.id}</td>
                        <td className={tableCell}>{hedge.pair}</td>
                        <td className={tableCell}>{formatCurrency(hedge.notional)}</td>
                        <td className={`${tableCell} font-medium`}>{formatRate(hedge.strikeRate)}</td>
                        <td className={tableCell}>
                          {hedge.desk ? <Address value={hedge.desk} /> : <span className="text-eq-muted">Not funded</span>}
                        </td>
                        <td className={tableCell}>
                          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                        </td>
                        <td className={tableCell}>
                          <TxLink hash={hedge.txHash} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
