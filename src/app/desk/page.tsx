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
  inputClass,
  tableCell,
  tableHead,
} from '@/components/ui';
import { emitRfqEvent, getRfqSocket, identifyRfqSocket, useRfqSocketConnected } from '@/lib/socket';
import {
  PREMIUM_PERCENT_MAX,
  STRIKE_RATE_MAX,
  parseNumericInput,
  validatePremiumPercent,
  validateStrikeRate,
} from '@/lib/validation';
import { ForwardSummary, fundDeskMarginOnChain, MARGIN_RATIO } from '@/lib/escrow';
import {
  ForwardActivatedEvent,
  ForwardSettledEvent,
  loadForwardsForAddress,
  loadKnownContracts,
  mergeByKey,
  rememberContract,
} from '@/lib/dashboard';

interface RFQItem {
  id: string;
  importerAddress: string;
  currencyPair: string;
  notionalUsd: number;
  maturityDays: number;
  status: string;
  /** Scoped by the backend to this desk's own quotes. */
  quotes?: AcceptedQuote[];
}

interface AcceptedQuote {
  id: string;
  rfqId: string;
  deskAddress: string;
  strikeRate: number;
  premiumPercent: number;
  deskMarginUsd: number;
  status?: string;
}

interface MatchedEscrow {
  rfqId: string;
  quoteId: string;
  currencyPair: string;
  notionalUsd: number;
  strikeRate: number;
  deskMarginUsd: number;
  contractId: string | null;
  creationTxHash: string | null;
  status:
    | 'AWAITING_ESCROW'
    | 'READY_TO_FUND'
    | 'FUNDING'
    | 'ACTIVE'
    | 'SETTLED'
    | 'CANCELLED'
    | 'DEFAULTED'
    | 'ERROR';
  errorMessage?: string;
  fundingTxHash?: string;
}

const ESCROW_STATUS: Record<MatchedEscrow['status'], { label: string; tone: Tone }> = {
  AWAITING_ESCROW: { label: 'Waiting for importer deposit', tone: 'pending' },
  READY_TO_FUND: { label: 'Ready to fund', tone: 'action' },
  FUNDING: { label: 'Depositing…', tone: 'action' },
  ACTIVE: { label: 'Active', tone: 'good' },
  SETTLED: { label: 'Settled', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  DEFAULTED: { label: 'Defaulted', tone: 'bad' },
  ERROR: { label: 'Funding failed', tone: 'bad' },
};

/** Starting point for the quote form; desks overwrite it with their own price. */
const SUGGESTED_RATES: Record<string, number> = {
  'NGN/USD': 1550,
  'ARS/USD': 950,
  'COP/USD': 4100,
  'BRL/USD': 5.6,
};

const formatRate = (n: number | string) =>
  Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });

/** RFQ states a desk can still quote on. */
const QUOTABLE_RFQ_STATUSES = new Set(['OPEN', 'QUOTED']);

const escrowKey = (e: MatchedEscrow) => e.quoteId;

function forwardToEscrow(f: ForwardSummary): MatchedEscrow {
  const status: MatchedEscrow['status'] =
    f.status === 'CREATED'
      ? 'READY_TO_FUND'
      : f.status === 'FUNDED'
        ? 'ACTIVE'
        : f.status;
  return {
    rfqId: f.rfqId ?? '',
    quoteId: f.quoteId ?? `contract-${f.contractId}`,
    currencyPair: f.currencyPair,
    notionalUsd: f.notionalUsd,
    strikeRate: f.strikeRate,
    // Matching margin; MARGIN_RATIO is used for both counterparties.
    deskMarginUsd: Math.round(f.notionalUsd * MARGIN_RATIO),
    contractId: f.contractId,
    creationTxHash: f.txHash ?? null,
    status,
  };
}

/** Accepted RFQs where this desk won but the importer hasn't created the escrow yet. */
function awaitingEscrowsFrom(rfqs: RFQItem[], deskAddress: string): MatchedEscrow[] {
  return rfqs.flatMap((rfq) => {
    if (rfq.status !== 'ACCEPTED') return [];
    const quote = rfq.quotes?.find((q) => q.deskAddress === deskAddress && q.status === 'ACCEPTED');
    if (!quote) return [];
    return [
      {
        rfqId: rfq.id,
        quoteId: quote.id,
        currencyPair: rfq.currencyPair,
        notionalUsd: Number(rfq.notionalUsd),
        strikeRate: Number(quote.strikeRate),
        deskMarginUsd: Number(quote.deskMarginUsd),
        contractId: null,
        creationTxHash: null,
        status: 'AWAITING_ESCROW' as const,
      },
    ];
  });
}

export default function DeskTerminal() {
  const { walletAddress, isConnecting, connectError, clearConnectError, connect } = useWallet();
  const [quoteNotice, setQuoteNotice] = useState<string | null>(null);
  const [rfqs, setRfqs] = useState<RFQItem[]>([]);
  const [selectedRfq, setSelectedRfq] = useState<RFQItem | null>(null);
  const [strikeRate, setStrikeRate] = useState<number | ''>(1550);
  const [premiumPercent, setPremiumPercent] = useState<number | ''>(2.5);
  const [matchedEscrows, setMatchedEscrows] = useState<MatchedEscrow[]>([]);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  const [isLoadingRfqs, setIsLoadingRfqs] = useState(true);
  const [isLoadingEscrows, setIsLoadingEscrows] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const socketConnected = useRfqSocketConnected();

  const strikeRateError = validateStrikeRate(strikeRate);
  const premiumError = validatePremiumPercent(premiumPercent);
  const canSubmitQuote =
    Boolean(walletAddress) && !strikeRateError && !premiumError && !isSubmittingQuote;

  useEffect(() => {
    const socket = getRfqSocket();

    let cancelled = false;
    setLoadError(null);
    setIsLoadingRfqs(true);

    // Identify (and wait for the ack) before fetching so the backend scopes
    // quotes to this desk and adds it to the desk room for live RFQ broadcasts.
    const identified = walletAddress
      ? identifyRfqSocket(walletAddress, 'MARKET_MAKER')
      : Promise.resolve();

    identified
      .then(() => emitRfqEvent<RFQItem[]>('get_open_rfqs', {}))
      .then((allRfqs) => {
        if (cancelled || !Array.isArray(allRfqs)) return;
        setRfqs(allRfqs.filter((r) => QUOTABLE_RFQ_STATUSES.has(r.status)));
        if (walletAddress) {
          // Skip quotes whose escrow we already know about, and let rows that
          // are already shown (e.g. on-chain forwards) take precedence.
          const escrowedQuoteIds = new Set(loadKnownContracts(walletAddress).map((c) => c.quoteId));
          const awaiting = awaitingEscrowsFrom(allRfqs, walletAddress).filter(
            (e) => !escrowedQuoteIds.has(e.quoteId),
          );
          setMatchedEscrows((prev) => mergeByKey(prev, awaiting, escrowKey));
        }
      })
      .catch((error) => {
        console.error('Failed to load RFQs:', error);
        if (!cancelled) setLoadError('Could not load RFQs from the RFQ server.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRfqs(false);
      });

    // Restore matched forwards after a refresh, including the contractId to fund.
    if (walletAddress) {
      setIsLoadingEscrows(true);
      loadForwardsForAddress(walletAddress)
        .then((forwards) => {
          if (cancelled) return;
          // The same wallet may also have created forwards as an importer
          // (shared localStorage); those aren't this desk's to fund.
          const escrows = forwards
            .filter(
              (f) =>
                f.importer !== walletAddress &&
                (f.status === 'CREATED' || f.marketMaker === walletAddress),
            )
            .map(forwardToEscrow);
          setMatchedEscrows((prev) => mergeByKey(escrows, prev, escrowKey));
        })
        .catch((error) => {
          console.error('Failed to load matched forwards:', error);
          if (!cancelled) setLoadError('Could not load your matched forwards from Soroban.');
        })
        .finally(() => {
          if (!cancelled) setIsLoadingEscrows(false);
        });
    }

    const onRfqBroadcast = (newRfq: RFQItem) => {
      setRfqs((prev) => [newRfq, ...prev]);
    };

    const onContractMatched = (data: { rfq: RFQItem; acceptedQuote: AcceptedQuote }) => {
      setRfqs((prev) => prev.filter((item) => item.id !== data.rfq.id));
      if (data.acceptedQuote.deskAddress !== walletAddress) return;

      setMatchedEscrows((prev) => [
        ...prev.filter((e) => e.quoteId !== data.acceptedQuote.id),
        {
          rfqId: data.rfq.id,
          quoteId: data.acceptedQuote.id,
          currencyPair: data.rfq.currencyPair,
          notionalUsd: data.rfq.notionalUsd,
          strikeRate: data.acceptedQuote.strikeRate,
          deskMarginUsd: data.acceptedQuote.deskMarginUsd,
          contractId: null,
          creationTxHash: null,
          status: 'AWAITING_ESCROW',
        },
      ]);
    };

    const onEscrowCreated = (data: { rfqId: string; quoteId: string; contractId: string; txHash: string }) => {
      if (walletAddress) {
        rememberContract(walletAddress, {
          contractId: data.contractId,
          rfqId: data.rfqId,
          quoteId: data.quoteId,
          txHash: data.txHash,
        });
      }
      setMatchedEscrows((prev) =>
        prev.map((escrow) =>
          escrow.rfqId === data.rfqId && escrow.quoteId === data.quoteId
            ? {
                ...escrow,
                contractId: data.contractId,
                creationTxHash: data.txHash,
                status: 'READY_TO_FUND',
              }
            : escrow,
        ),
      );
    };

    const updateByContract = (contractId: string, patch: Partial<MatchedEscrow>) =>
      setMatchedEscrows((prev) =>
        prev.map((e) => (e.contractId === String(contractId) ? { ...e, ...patch } : e)),
      );

    const onForwardActivated = (data: ForwardActivatedEvent) =>
      updateByContract(data.contractId, { status: 'ACTIVE', errorMessage: undefined });

    const onForwardSettled = (data: ForwardSettledEvent) =>
      updateByContract(data.contractId, { status: 'SETTLED' });

    socket.on('rfq_broadcast', onRfqBroadcast);
    socket.on('contract_matched', onContractMatched);
    socket.on('escrow_created', onEscrowCreated);
    socket.on('forward_activated', onForwardActivated);
    socket.on('forward_settled', onForwardSettled);

    return () => {
      cancelled = true;
      socket.off('rfq_broadcast', onRfqBroadcast);
      socket.off('contract_matched', onContractMatched);
      socket.off('escrow_created', onEscrowCreated);
      socket.off('forward_activated', onForwardActivated);
      socket.off('forward_settled', onForwardSettled);
    };
  }, [walletAddress]);

  const handleFundEscrow = async (escrow: MatchedEscrow) => {
    if (!walletAddress || !escrow.contractId) return;

    setMatchedEscrows((prev) =>
      prev.map((e) =>
        e.quoteId === escrow.quoteId ? { ...e, status: 'FUNDING', errorMessage: undefined } : e,
      ),
    );

    try {
      const { txHash } = await fundDeskMarginOnChain({
        deskPublicKey: walletAddress,
        contractId: escrow.contractId,
        deskMarginUsd: escrow.deskMarginUsd,
      });

      setMatchedEscrows((prev) =>
        prev.map((e) =>
          e.quoteId === escrow.quoteId ? { ...e, status: 'ACTIVE', fundingTxHash: txHash } : e,
        ),
      );
    } catch (error) {
      console.error('Failed to fund escrow on-chain:', error);
      setMatchedEscrows((prev) =>
        prev.map((e) =>
          e.quoteId === escrow.quoteId
            ? {
                ...e,
                status: 'ERROR',
                errorMessage: error instanceof Error ? error.message : 'Failed to fund escrow.',
              }
            : e,
        ),
      );
    }
  };

  const handleOpenQuoteModal = (rfq: RFQItem) => {
    setQuoteError(null);
    setSelectedRfq(rfq);
    setStrikeRate(SUGGESTED_RATES[rfq.currencyPair] ?? '');
    setPremiumPercent(2.5);
  };

  const closeQuoteModal = () => {
    setSelectedRfq(null);
    setQuoteError(null);
  };

  useEffect(() => {
    if (!selectedRfq) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeQuoteModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRfq]);

  const handleSubmitQuote = async () => {
    if (!selectedRfq) return;
    if (!walletAddress) {
      setQuoteError('Connect your desk wallet before submitting a quote.');
      return;
    }
    if (strikeRateError || premiumError || strikeRate === '' || premiumPercent === '') return;

    setQuoteError(null);
    setIsSubmittingQuote(true);
    try {
      await emitRfqEvent('submit_quote', {
        rfqId: selectedRfq.id,
        deskAddress: walletAddress,
        strikeRate,
        premiumPercent,
        deskMarginUsd: Math.round(selectedRfq.notionalUsd * MARGIN_RATIO),
      });
      closeQuoteModal();
      setQuoteNotice(
        `Quote sent: ${formatRate(strikeRate)} on ${formatCurrency(Number(selectedRfq.notionalUsd))} ${selectedRfq.currencyPair}. You’ll see it under Won trades if the importer accepts.`,
      );
    } catch (error) {
      setQuoteError(error instanceof Error ? error.message : 'Failed to submit quote.');
    } finally {
      setIsSubmittingQuote(false);
    }
  };

  return (
    <AppShell
      active="/desk"
      title="Desk terminal"
      description="Quote incoming forward requests and fund your side of the trades you win."
      walletAddress={walletAddress}
      walletLabel="Desk"
      isConnecting={isConnecting}
      onConnect={connect}
      socketConnected={socketConnected}
    >
      <div className="space-y-6">
        {(connectError || loadError || quoteNotice) && (
          <div className="space-y-3">
            {connectError && (
              <Notice tone="error" onDismiss={clearConnectError}>
                {connectError}
              </Notice>
            )}
            {loadError && (
              <Notice tone="error" onDismiss={() => setLoadError(null)}>
                {loadError}
              </Notice>
            )}
            {quoteNotice && (
              <Notice tone="success" onDismiss={() => setQuoteNotice(null)}>
                {quoteNotice}
              </Notice>
            )}
          </div>
        )}

        <Panel
          title="Incoming requests"
          description="Importers waiting for a forward rate. New requests appear live."
          actions={<StatusBadge tone="neutral">{rfqs.length} open</StatusBadge>}
        >
          {rfqs.length === 0 ? (
            <EmptyState title={isLoadingRfqs ? 'Loading requests…' : 'No open requests'}>
              {isLoadingRfqs ? undefined : 'New requests from importers will appear here the moment they are sent.'}
            </EmptyState>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full text-sm">
                <thead className={tableHead}>
                  <tr>
                    <th scope="col" className={`${tableCell} font-medium`}>Importer</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Currency</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Amount</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Pays in</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Status</th>
                    <th scope="col" className={tableCell}><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-eq-line">
                  {rfqs.map((rfq) => (
                    <tr key={rfq.id}>
                      <td className={tableCell}>
                        <Address value={rfq.importerAddress} />
                      </td>
                      <td className={`${tableCell} font-medium`}>{rfq.currencyPair}</td>
                      <td className={tableCell}>{formatCurrency(Number(rfq.notionalUsd))}</td>
                      <td className={tableCell}>{rfq.maturityDays} days</td>
                      <td className={tableCell}>
                        <StatusBadge tone={rfq.status === 'QUOTED' ? 'neutral' : 'pending'}>
                          {rfq.status === 'QUOTED' ? 'Has quotes' : 'Needs a quote'}
                        </StatusBadge>
                      </td>
                      <td className={`${tableCell} text-right`}>
                        <Button
                          size="sm"
                          onClick={() => handleOpenQuoteModal(rfq)}
                          disabled={!walletAddress}
                          title={walletAddress ? undefined : 'Connect your wallet to quote'}
                        >
                          Quote
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!walletAddress && rfqs.length > 0 && (
            <p className="border-t border-eq-line px-5 py-3 text-sm text-eq-muted sm:px-6">
              Connect your wallet to quote on these requests.
            </p>
          )}
        </Panel>

        <Panel
          title="Won trades"
          description="When an importer accepts your quote and deposits, fund your collateral to activate the forward."
        >
          {matchedEscrows.length === 0 ? (
            <EmptyState title={isLoadingEscrows ? 'Loading your trades…' : 'No won trades yet'}>
              {isLoadingEscrows ? undefined : 'Trades appear here when an importer accepts one of your quotes.'}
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
                    <th scope="col" className={`${tableCell} font-medium`}>Your collateral</th>
                    <th scope="col" className={`${tableCell} font-medium`}>Status</th>
                    <th scope="col" className={tableCell}><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-eq-line">
                  {matchedEscrows.map((escrow) => {
                    const status = ESCROW_STATUS[escrow.status];
                    const canFund = escrow.status === 'READY_TO_FUND' || escrow.status === 'ERROR';
                    return (
                      <tr key={escrow.quoteId}>
                        <td className={`${tableCell} font-medium`}>
                          {escrow.contractId ? `#${escrow.contractId}` : <span className="font-normal text-eq-muted">Not created</span>}
                        </td>
                        <td className={tableCell}>{escrow.currencyPair}</td>
                        <td className={tableCell}>{formatCurrency(Number(escrow.notionalUsd))}</td>
                        <td className={`${tableCell} font-medium`}>{formatRate(escrow.strikeRate)}</td>
                        <td className={tableCell}>{formatCurrency(Number(escrow.deskMarginUsd))}</td>
                        <td className={tableCell}>
                          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                          {escrow.status === 'ERROR' && escrow.errorMessage && (
                            <p className="mt-1 max-w-[32ch] text-xs text-red-700">{escrow.errorMessage}</p>
                          )}
                        </td>
                        <td className={`${tableCell} text-right`}>
                          {canFund ? (
                            <Button size="sm" onClick={() => handleFundEscrow(escrow)}>
                              {escrow.status === 'ERROR' ? 'Try again' : 'Fund collateral'}
                            </Button>
                          ) : escrow.fundingTxHash ? (
                            <TxLink hash={escrow.fundingTxHash} />
                          ) : null}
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

      {selectedRfq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-eq-ink/40 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeQuoteModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quote-dialog-title"
            className="w-full max-w-md rounded-2xl border border-eq-line bg-white shadow-[0_24px_64px_-24px_rgba(14,28,25,0.45)]"
          >
            <div className="border-b border-eq-line px-6 py-4">
              <h3 id="quote-dialog-title" className="text-lg font-semibold tracking-tight">
                Quote {selectedRfq.currencyPair}
              </h3>
              <p className="mt-0.5 text-sm text-eq-muted">
                {formatCurrency(Number(selectedRfq.notionalUsd))} paid in {selectedRfq.maturityDays} days
              </p>
            </div>

            <form
              className="space-y-5 px-6 py-5"
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitQuote();
              }}
            >
              {quoteError && <Notice tone="error">{quoteError}</Notice>}

              <Field
                label="Forward rate"
                htmlFor="quote-strike"
                error={strikeRateError}
                hint={`${selectedRfq.currencyPair.split('/')[0]} per USD at maturity`}
              >
                <input
                  id="quote-strike"
                  type="number"
                  inputMode="decimal"
                  autoFocus
                  value={strikeRate}
                  min={0.0001}
                  max={STRIKE_RATE_MAX}
                  step="any"
                  required
                  aria-invalid={Boolean(strikeRateError)}
                  aria-describedby={strikeRateError ? 'quote-strike-error' : undefined}
                  onChange={(e) => setStrikeRate(parseNumericInput(e.target.value))}
                  className={inputClass(Boolean(strikeRateError))}
                />
              </Field>

              <Field label="Premium (%)" htmlFor="quote-premium" error={premiumError}>
                <input
                  id="quote-premium"
                  type="number"
                  inputMode="decimal"
                  value={premiumPercent}
                  min={0}
                  max={PREMIUM_PERCENT_MAX}
                  step="0.01"
                  required
                  aria-invalid={Boolean(premiumError)}
                  aria-describedby={premiumError ? 'quote-premium-error' : undefined}
                  onChange={(e) => setPremiumPercent(parseNumericInput(e.target.value))}
                  className={inputClass(Boolean(premiumError))}
                />
              </Field>

              <div className="flex justify-between gap-4 rounded-xl bg-eq-canvas px-4 py-3 text-sm">
                <span className="text-eq-muted">Collateral if you win</span>
                <span className="font-semibold">
                  {formatCurrency(Math.round(Number(selectedRfq.notionalUsd) * MARGIN_RATIO))} USDC
                </span>
              </div>

              <div className="flex gap-3 pt-1">
                <Button variant="secondary" className="flex-1" onClick={closeQuoteModal}>
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" disabled={!canSubmitQuote}>
                  {isSubmittingQuote ? 'Sending quote…' : 'Send quote'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
