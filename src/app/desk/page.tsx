'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { connectFreighter, formatAddress, formatCurrency } from '@/lib/stellar';
import { getRfqSocket } from '@/lib/socket';
import { fundDeskMarginOnChain, MARGIN_RATIO } from '@/lib/escrow';

interface RFQItem {
  id: string;
  importerAddress: string;
  currencyPair: string;
  notionalUsd: number;
  maturityDays: number;
  status: string;
}

interface AcceptedQuote {
  id: string;
  rfqId: string;
  deskAddress: string;
  strikeRate: number;
  premiumPercent: number;
  deskMarginUsd: number;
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
  status: 'AWAITING_ESCROW' | 'READY_TO_FUND' | 'FUNDING' | 'ACTIVE' | 'ERROR';
  errorMessage?: string;
  fundingTxHash?: string;
}

export default function DeskTerminal() {
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [rfqs, setRfqs] = useState<RFQItem[]>([]);
  const [selectedRfq, setSelectedRfq] = useState<RFQItem | null>(null);
  const [strikeRate, setStrikeRate] = useState<number | ''>(1550);
  const [premiumPercent, setPremiumPercent] = useState<number | ''>(2.5);
  const [matchedEscrows, setMatchedEscrows] = useState<MatchedEscrow[]>([]);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  useEffect(() => {
    const socket = getRfqSocket();

    socket.emit('get_open_rfqs', (openRfqs: RFQItem[]) => {
      if (Array.isArray(openRfqs)) {
        setRfqs(openRfqs);
      }
    });

    const onRfqBroadcast = (newRfq: RFQItem) => {
      setRfqs((prev) => [newRfq, ...prev]);
    };

    const onContractMatched = (data: { rfq: RFQItem; acceptedQuote: AcceptedQuote }) => {
      setRfqs((prev) => prev.filter((item) => item.id !== data.rfq.id));
      if (data.acceptedQuote.deskAddress !== walletAddress) return;

      setMatchedEscrows((prev) => [
        ...prev,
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

    socket.on('rfq_broadcast', onRfqBroadcast);
    socket.on('contract_matched', onContractMatched);
    socket.on('escrow_created', onEscrowCreated);

    return () => {
      socket.off('rfq_broadcast', onRfqBroadcast);
      socket.off('contract_matched', onContractMatched);
      socket.off('escrow_created', onEscrowCreated);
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

  const handleConnectWallet = async () => {
    const pubKey = await connectFreighter();
    if (pubKey) {
      setWalletAddress(pubKey);
    }
  };

  const handleOpenQuoteModal = (rfq: RFQItem) => {
    setQuoteError(null);
    setSelectedRfq(rfq);
    if (rfq.currencyPair === 'NGN/USD') setStrikeRate(1550);
    else if (rfq.currencyPair === 'ARS/USD') setStrikeRate(950);
    else setStrikeRate(4000);
    setPremiumPercent(2.5);
  };

  const handleSubmitQuote = () => {
    if (!selectedRfq) return;
    setQuoteError(null);
    const sr = typeof strikeRate === 'number' ? strikeRate : NaN;
    const pp = typeof premiumPercent === 'number' ? premiumPercent : NaN;
    if (!Number.isFinite(sr) || sr <= 0) {
      setQuoteError('Strike rate must be a positive number.');
      return;
    }
    if (sr > 1000000) {
      setQuoteError('Strike rate exceeds the maximum allowed (1,000,000).');
      return;
    }
    if (!Number.isFinite(pp) || pp <= 0) {
      setQuoteError('Premium percent must be a positive number.');
      return;
    }
    if (pp > 100) {
      setQuoteError('Premium percent cannot exceed 100%.');
      return;
    }
    const socket = getRfqSocket();

    const payload = {
      rfqId: selectedRfq.id,
      deskAddress: walletAddress || 'GCD...DESK_DEFAULT',
      strikeRate: sr,
      premiumPercent: pp,
      deskMarginUsd: Math.round(selectedRfq.notionalUsd * MARGIN_RATIO),
    };

    socket.emit('submit_quote', payload, () => {
      setSelectedRfq(null);
      alert(`Quote submitted for ${selectedRfq.currencyPair} at strike ${sr}!`);
    });
  };

  return (
    <div className="min-h-screen p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex justify-between items-center border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-3xl font-bold text-white">OTC Market Maker Terminal</h1>
          <p className="text-slate-400 text-sm">Quote RFQs and manage institutional liquidity</p>
        </div>
        <div className="flex items-center gap-4">
          {walletAddress ? (
            <div className="bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl text-sky-400 font-mono text-xs">
              🔵 Desk: {formatAddress(walletAddress)}
            </div>
          ) : (
            <button
              onClick={handleConnectWallet}
              className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-md transition-all"
            >
              Connect Desk Wallet
            </button>
          )}
          <Link href="/" className="text-slate-400 hover:text-white text-sm">
            ← Home
          </Link>
        </div>
      </div>

      <div className="bg-slate-900/80 p-6 rounded-2xl border border-slate-800 space-y-4">
        <h2 className="text-xl font-semibold text-white">Live RFQ Order Flow</h2>
        {rfqs.length === 0 ? (
          <div className="text-slate-500 text-sm text-center py-12 border border-dashed border-slate-800 rounded-xl">
            Waiting for live RFQs broadcasted by importers...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-400">
              <thead className="bg-slate-950 text-slate-300 uppercase text-xs">
                <tr>
                  <th className="p-3">RFQ ID</th>
                  <th className="p-3">Importer</th>
                  <th className="p-3">Pair</th>
                  <th className="p-3">Notional (USDC)</th>
                  <th className="p-3">Maturity</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rfqs.map((rfq) => (
                  <tr key={rfq.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="p-3 font-mono text-sky-400">{rfq.id}</td>
                    <td className="p-3 font-mono text-xs">{formatAddress(rfq.importerAddress)}</td>
                    <td className="p-3 font-semibold text-white">{rfq.currencyPair}</td>
                    <td className="p-3">{formatCurrency(rfq.notionalUsd)}</td>
                    <td className="p-3">{rfq.maturityDays} Days</td>
                    <td className="p-3 text-emerald-400 font-semibold">{rfq.status}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleOpenQuoteModal(rfq)}
                        className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow transition-all"
                      >
                        Quote Rate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-slate-900/80 p-6 rounded-2xl border border-slate-800 space-y-4">
        <h2 className="text-xl font-semibold text-white">Matched Forwards — Escrow Funding</h2>
        {matchedEscrows.length === 0 ? (
          <div className="text-slate-500 text-sm text-center py-8">
            No matched quotes yet. Once an importer accepts your quote, fund your margin here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-400">
              <thead className="bg-slate-950 text-slate-300 uppercase text-xs">
                <tr>
                  <th className="p-3">Contract ID</th>
                  <th className="p-3">Pair</th>
                  <th className="p-3">Notional</th>
                  <th className="p-3">Your Margin</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {matchedEscrows.map((escrow) => (
                  <tr key={escrow.quoteId} className="border-b border-slate-800/50">
                    <td className="p-3 font-mono text-sky-400">{escrow.contractId ?? '—'}</td>
                    <td className="p-3 font-semibold text-white">{escrow.currencyPair}</td>
                    <td className="p-3">{formatCurrency(escrow.notionalUsd)}</td>
                    <td className="p-3">{formatCurrency(escrow.deskMarginUsd)}</td>
                    <td className="p-3">
                      {escrow.status === 'ERROR' ? (
                        <span className="text-red-400 font-semibold">{escrow.errorMessage}</span>
                      ) : (
                        <span className="text-emerald-400 font-semibold">
                          {
                            {
                              AWAITING_ESCROW: 'Awaiting Importer Escrow',
                              READY_TO_FUND: 'Ready to Fund',
                              FUNDING: 'Depositing…',
                              ACTIVE: 'Active (Funded)',
                            }[escrow.status]
                          }
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleFundEscrow(escrow)}
                        disabled={escrow.status !== 'READY_TO_FUND' && escrow.status !== 'ERROR'}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow transition-all"
                      >
                        {escrow.status === 'ACTIVE' ? 'Funded' : 'Fund Escrow'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedRfq && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-md w-full space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">Submit Quote for {selectedRfq.currencyPair}</h3>
              <button
                onClick={() => { setSelectedRfq(null); setQuoteError(null); }}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {quoteError && (
                <div className="bg-red-950/50 border border-red-900 text-red-400 text-xs px-3 py-2 rounded-lg">
                  {quoteError}
                </div>
              )}
              <div className="bg-slate-950 p-3 rounded-lg text-xs space-y-1 text-slate-400">
                <div>Notional: <span className="text-white font-semibold">{formatCurrency(selectedRfq.notionalUsd)}</span></div>
                <div>Tenor: <span className="text-white font-semibold">{selectedRfq.maturityDays} Days</span></div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Quoted Strike Rate</label>
                <input
                  type="number"
                  value={strikeRate}
                  min={0.0001}
                  max={1000000}
                  step="any"
                  required
                  onChange={(e) => {
                    const v = e.target.value;
                    setStrikeRate(v === '' ? '' : Number(v));
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Premium Fee (%)</label>
                <input
                  type="number"
                  value={premiumPercent}
                  min={0.01}
                  max={100}
                  step="0.01"
                  required
                  onChange={(e) => {
                    const v = e.target.value;
                    setPremiumPercent(v === '' ? '' : Number(v));
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setSelectedRfq(null); setQuoteError(null); }}
                  className="w-1/2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitQuote}
                  className="w-1/2 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm shadow-lg transition-all"
                >
                  Submit Quote
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
