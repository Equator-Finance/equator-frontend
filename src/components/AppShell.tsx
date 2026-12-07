'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import Mark from '@/components/Mark';
import { Address, Button, focusRing } from '@/components/ui';

const ROLES = [
  { href: '/importer', label: 'Importer portal' },
  { href: '/desk', label: 'Desk terminal' },
] as const;

export default function AppShell({
  active,
  title,
  description,
  walletAddress,
  walletLabel,
  isConnecting,
  onConnect,
  socketConnected,
  children,
}: {
  active: '/importer' | '/desk';
  title: string;
  description: string;
  walletAddress: string | null;
  walletLabel: string;
  isConnecting: boolean;
  onConnect: () => void;
  socketConnected: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-eq-line bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-6">
            <Link href="/" className={`flex items-center gap-2.5 rounded ${focusRing}`}>
              <Mark className="h-6 w-6 text-eq-ink" />
              <span className="font-semibold tracking-tight">Equator</span>
            </Link>
            <nav aria-label="Workspace" className="flex gap-1 rounded-lg bg-eq-mist p-1">
              {ROLES.map((r) => (
                <Link
                  key={r.href}
                  href={r.href}
                  aria-current={active === r.href ? 'page' : undefined}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${focusRing} ${
                    active === r.href ? 'bg-white text-eq-ink shadow-sm' : 'text-eq-muted hover:text-eq-ink'
                  }`}
                >
                  {r.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <span role="status" className="flex items-center gap-2 text-sm text-eq-muted">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${socketConnected ? 'bg-eq-gain' : 'animate-pulse bg-amber-500'}`}
              />
              {socketConnected ? 'Live quotes' : 'Connecting…'}
            </span>
            {walletAddress ? (
              <span className="flex items-center gap-2 rounded-lg border border-eq-line px-3 py-1.5 text-sm">
                <span className="text-eq-muted">{walletLabel}</span>
                <Address value={walletAddress} />
              </span>
            ) : (
              <Button size="sm" onClick={onConnect} disabled={isConnecting}>
                {isConnecting ? 'Connecting…' : 'Connect wallet'}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">{title}</h1>
            <p className="mt-2 max-w-[60ch] text-eq-muted">{description}</p>
          </div>
          <span className="rounded-full border border-eq-line bg-white px-3 py-1 text-sm text-eq-muted">
            Stellar testnet
          </span>
        </div>
        {children}
      </main>
    </div>
  );
}
